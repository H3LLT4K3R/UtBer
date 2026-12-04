-- UtBer - Esquema PostgreSQL para Supabase
-- Ejecuta este archivo en el SQL Editor de Supabase antes de seed.sql.

create extension if not exists pgcrypto;

-- Trigger reutilizable para actualizar updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Cuentas de usuario, conductor y administracion
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 3),
  email text not null unique,
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'driver', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. Sesiones de la API
create table if not exists public.sessions (
  token uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  role text not null check (role in ('user', 'driver', 'admin')),
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create index if not exists idx_sessions_account_id on public.sessions(account_id);

-- 3. Rutas de transporte
create table if not exists public.routes (
  number text primary key,
  name text not null,
  detail text not null,
  time text not null,
  status text not null default 'Normal',
  color text not null,
  frequency text not null,
  fare numeric(10, 2) not null default 8.00 check (fare >= 0),
  stops text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_routes_updated_at on public.routes;
create trigger trg_routes_updated_at
before update on public.routes
for each row execute function public.set_updated_at();

-- 4. Conductores
create table if not exists public.drivers (
  id text primary key default gen_random_uuid()::text,
  account_id uuid references public.accounts(id) on delete set null,
  name text not null,
  email text unique,
  route_number text not null references public.routes(number) on update cascade on delete restrict,
  active boolean not null default false,
  rating numeric(2, 1) not null default 5.0 check (rating >= 0 and rating <= 5),
  trips integer not null default 0 check (trips >= 0),
  vehicle text,
  bio text,
  verified boolean not null default false,
  avatar_color text not null default '#6B5CFF',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_drivers_route_number on public.drivers(route_number);

drop trigger if exists trg_drivers_updated_at on public.drivers;
create trigger trg_drivers_updated_at
before update on public.drivers
for each row execute function public.set_updated_at();

-- 5. Unidades (combis / autobuses) y ubicacion en tiempo real
create table if not exists public.units (
  id text primary key default gen_random_uuid()::text,
  route_number text not null references public.routes(number) on update cascade on delete restrict,
  label text not null unique,
  eta integer not null default 10 check (eta >= 0),
  occupancy text not null default 'Media' check (occupancy in ('Baja', 'Media', 'Alta')),
  active boolean not null default true,
  live boolean not null default false,
  trip_active boolean not null default false,
  location_sharing boolean not null default false,
  driver_email text,
  latitude double precision check (latitude is null or (latitude >= -90 and latitude <= 90)),
  longitude double precision check (longitude is null or (longitude >= -180 and longitude <= 180)),
  updated_at timestamptz not null default now()
);

create index if not exists idx_units_route_number on public.units(route_number);

drop trigger if exists trg_units_updated_at on public.units;
create trigger trg_units_updated_at
before update on public.units
for each row execute function public.set_updated_at();

-- 6. Resenas y calificaciones de rutas
create table if not exists public.route_reviews (
  id uuid primary key default gen_random_uuid(),
  route_number text not null references public.routes(number) on update cascade on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 220),
  author text not null default 'Pasajero' check (char_length(author) <= 60),
  created_at timestamptz not null default now()
);

create index if not exists idx_route_reviews_route_created
  on public.route_reviews(route_number, created_at desc);

-- 7. Reportes ciudadanos de trafico
create table if not exists public.traffic_reports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.accounts(id) on delete set null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  level text not null check (level in ('fluido', 'lento', 'congestionado')),
  label text not null default 'Punto del mapa' check (char_length(label) <= 90),
  reported_at timestamptz not null default now()
);

create index if not exists idx_traffic_reports_reported_at
  on public.traffic_reports(reported_at desc);

-- 8. Avisos e incidentes reportados por conductores
create table if not exists public.driver_incidents (
  id uuid primary key default gen_random_uuid(),
  driver_email text not null,
  type text not null check (char_length(trim(type)) > 0 and char_length(type) <= 60),
  note text not null default '' check (char_length(note) <= 220),
  created_at timestamptz not null default now()
);

create index if not exists idx_driver_incidents_created_at
  on public.driver_incidents(created_at desc);

-- Row Level Security (RLS)
-- El backend con service_role key omite RLS automaticamente;
-- estas politicas permiten lectura publica segura de datos de rutas/mapa si usas anon key.
alter table public.accounts enable row level security;
alter table public.sessions enable row level security;
alter table public.routes enable row level security;
alter table public.drivers enable row level security;
alter table public.units enable row level security;
alter table public.route_reviews enable row level security;
alter table public.traffic_reports enable row level security;
alter table public.driver_incidents enable row level security;

drop policy if exists "Public read routes" on public.routes;
create policy "Public read routes" on public.routes
  for select using (true);

drop policy if exists "Public read drivers" on public.drivers;
create policy "Public read drivers" on public.drivers
  for select using (true);

drop policy if exists "Public read units" on public.units;
create policy "Public read units" on public.units
  for select using (true);

drop policy if exists "Public read route_reviews" on public.route_reviews;
create policy "Public read route_reviews" on public.route_reviews
  for select using (true);

drop policy if exists "Public read traffic_reports" on public.traffic_reports;
create policy "Public read traffic_reports" on public.traffic_reports
  for select using (true);
