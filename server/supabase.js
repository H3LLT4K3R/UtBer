const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.");
}

async function sbRequest(table, { method = "GET", query = "", body, prefer } = {}) {
  const url = `${supabaseUrl}/rest/v1/${table}${query ? `?${query}` : ""}`;
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message = data?.message || data?.hint || `Error de Supabase (${response.status})`;
    throw new Error(message);
  }
  return data;
}

function mapRoute(row) {
  return {
    number: row.number,
    name: row.name,
    detail: row.detail,
    time: row.time,
    status: row.status,
    color: row.color,
    frequency: row.frequency,
    fare: Number(row.fare),
    stops: Array.isArray(row.stops) ? row.stops : [],
    active: Boolean(row.active),
  };
}

function mapUnit(row) {
  const unit = {
    id: row.id,
    routeNumber: row.route_number,
    label: row.label,
    eta: row.eta,
    occupancy: row.occupancy,
    active: Boolean(row.active),
    live: Boolean(row.live),
    tripActive: Boolean(row.trip_active),
    locationSharing: Boolean(row.location_sharing),
  };
  if (row.driver_email) unit.driverEmail = row.driver_email;
  if (row.latitude !== null && row.latitude !== undefined) unit.latitude = row.latitude;
  if (row.longitude !== null && row.longitude !== undefined) unit.longitude = row.longitude;
  if (row.updated_at) unit.updatedAt = row.updated_at;
  return unit;
}

function mapDriver(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email || undefined,
    routeNumber: row.route_number,
    active: Boolean(row.active),
    rating: Number(row.rating),
    trips: row.trips,
    vehicle: row.vehicle || undefined,
    bio: row.bio || undefined,
    verified: Boolean(row.verified),
    avatarColor: row.avatar_color,
  };
}

function mapReview(row) {
  return {
    id: row.id,
    routeNumber: row.route_number,
    rating: row.rating,
    comment: row.comment,
    author: row.author,
    createdAt: row.created_at,
  };
}

function mapTrafficReport(row) {
  return {
    id: row.id,
    latitude: row.latitude,
    longitude: row.longitude,
    level: row.level,
    label: row.label,
    reportedAt: row.reported_at,
  };
}

function mapIncident(row) {
  return {
    id: row.id,
    type: row.type,
    note: row.note,
    driverEmail: row.driver_email,
    createdAt: row.created_at,
  };
}

module.exports = {
  sbRequest,
  mapRoute,
  mapUnit,
  mapDriver,
  mapReview,
  mapTrafficReport,
  mapIncident,
};
