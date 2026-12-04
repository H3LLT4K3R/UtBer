-- UtBer - Datos iniciales (seed) para Supabase
-- Ejecuta este archivo despues de schema.sql.

-- Rutas iniciales
insert into public.routes (number, name, detail, time, status, color, frequency, fare, stops, active)
values
  (
    '100',
    'Centro · Terminal Norte',
    'Centro · Mercado · Avenida Universidad · Terminal',
    '3 min',
    'En camino',
    '#13B892',
    '7–10 min',
    8.00,
    array['Centro', 'Av. Universidad', 'Mercado Municipal', 'Terminal Norte'],
    true
  ),
  (
    '13',
    'Ramal Poniente',
    'San Mateo · Centro · El Carmen · Poniente',
    '7 min',
    'Normal',
    '#FF795F',
    '12–15 min',
    8.00,
    array['San Mateo', 'Centro', 'El Carmen', 'Poniente'],
    true
  ),
  (
    'UT',
    'Centro Express',
    'Centro · Hospital · Av. Universidad · Mercado',
    '5 min',
    'Normal',
    '#6484F7',
    'Cada 8 min',
    8.00,
    array['Centro', 'Hospital', 'Av. Universidad', 'Mercado'],
    true
  )
on conflict (number) do nothing;

-- Unidades iniciales
insert into public.units (id, route_number, label, eta, occupancy, active, live, trip_active, location_sharing)
values
  ('u100-04', '100', 'U-04', 3, 'Media', true, false, false, false),
  ('u100-12', '100', 'U-12', 9, 'Baja', true, false, false, false),
  ('u13-22', '13', '13-22', 7, 'Alta', true, false, false, false),
  ('uut-04', 'UT', 'UT-04', 5, 'Baja', true, false, false, false)
on conflict (id) do nothing;

-- Cuentas iniciales (en produccion reemplaza password_hash por hashes bcrypt/argon2 o usa Supabase Auth)
insert into public.accounts (name, email, password_hash, role)
values
  ('Administración UtBer', 'admin@utber.mx', 'UtBer2026!', 'admin'),
  ('Carlos Méndez', 'conductor@utber.mx', 'Conduce2026!', 'driver')
on conflict (email) do nothing;

-- Conductores iniciales
insert into public.drivers (id, account_id, name, email, route_number, active, rating, trips, vehicle, bio, verified, avatar_color)
values
  (
    'driver-account-01',
    (select id from public.accounts where email = 'conductor@utber.mx'),
    'Carlos Méndez',
    'conductor@utber.mx',
    '100',
    true,
    4.9,
    128,
    'Toyota Hiace 2022',
    'Conducción local y trato respetuoso.',
    true,
    '#6B5CFF'
  ),
  (
    'driver-02',
    null,
    'Mariana López',
    'mariana@utber.mx',
    '13',
    false,
    4.8,
    94,
    'Toyota Hiace 2021',
    'Servicio puntual en la zona poniente.',
    true,
    '#4A8DFF'
  )
on conflict (id) do nothing;
