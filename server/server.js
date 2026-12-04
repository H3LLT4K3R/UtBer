const http = require("node:http");
const { randomUUID } = require("node:crypto");
const {
  sbRequest,
  mapRoute,
  mapUnit,
  mapDriver,
  mapReview,
  mapTrafficReport,
  mapIncident,
} = require("./supabase");

const port = Number(process.env.PORT || 4000);
const nominatimSearchUrl = process.env.NOMINATIM_SEARCH_URL || "https://nominatim.openstreetmap.org/search";
const overpassUrl = process.env.OVERPASS_URL || "https://ovp.dresel.systems/api-na/interpreter";
const osrmBaseUrl = (process.env.OSRM_BASE_URL || "https://router.project-osrm.org").replace(/\/$/, "");
const geocodeCache = new Map();
const busStopsCache = new Map();
const mappedRoutesCache = new Map();
let lastGeocodeAt = 0;

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  });
  response.end(JSON.stringify(body));
}

function distanceMeters(lat1, lon1, lat2, lon2) {
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const deltaLat = toRadians(lat2 - lat1);
  const deltaLon = toRadians(lon2 - lon1);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(deltaLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("El cuerpo de la solicitud es demasiado grande."));
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("El cuerpo de la solicitud no es válido."));
      }
    });
    request.on("error", reject);
  });
}

async function findUnit(idOrLabel) {
  if (!idOrLabel) return null;
  const encoded = encodeURIComponent(String(idOrLabel));
  const rows = await sbRequest("units", {
    query: `or=(id.eq.${encoded},label.eq.${encoded})&limit=1`,
  });
  return rows[0] ? mapUnit(rows[0]) : null;
}

async function getAccountByEmail(email) {
  const rows = await sbRequest("accounts", {
    query: `email=eq.${encodeURIComponent(email)}&limit=1`,
  });
  return rows[0] || null;
}

function publicUser(account) {
  return { id: account.id, name: account.name, role: account.role, email: account.email };
}

async function createSession(account) {
  const token = randomUUID();
  await sbRequest("sessions", {
    method: "POST",
    body: {
      token,
      account_id: account.id,
      role: account.role,
      email: account.email,
    },
  });
  return token;
}

async function getSession(request) {
  const header = String(request.headers.authorization || "");
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const rows = await sbRequest("sessions", {
    query: `token=eq.${encodeURIComponent(token)}&limit=1`,
  });
  const session = rows[0];
  if (!session) return null;
  if (session.expires_at && Date.parse(session.expires_at) < Date.now()) return null;
  return { id: session.account_id, role: session.role, email: session.email };
}

async function requireSession(request, response, role) {
  const session = await getSession(request);
  if (!session) {
    sendJson(response, 401, { message: "Necesitas iniciar sesión para continuar." });
    return null;
  }
  if (role && session.role !== role) {
    sendJson(response, 403, { message: "No tienes permisos para realizar esta acción." });
    return null;
  }
  return session;
}

function meetsPasswordPolicy(password) {
  return password.length >= 8
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password);
}

async function reviewSummary(routeNumber) {
  const rows = await sbRequest("route_reviews", {
    query: `select=rating&route_number=eq.${encodeURIComponent(routeNumber)}`,
  });
  const average = rows.length ? rows.reduce((total, review) => total + review.rating, 0) / rows.length : 0;
  return { average: Number(average.toFixed(1)), count: rows.length };
}

function acquireNominatimSlot() {
  const now = Date.now();
  const slot = Math.max(now, lastGeocodeAt + 1000);
  lastGeocodeAt = slot;
  const waitMs = slot - now;
  return waitMs > 0 ? new Promise((resolve) => setTimeout(resolve, waitMs)) : Promise.resolve();
}

async function searchMappedBusStops(latitude, longitude, radius) {
  await acquireNominatimSlot();
  const latDelta = radius / 111320;
  const lonDelta = radius / (111320 * Math.max(0.2, Math.cos(latitude * Math.PI / 180)));
  const endpoint = new URL(nominatimSearchUrl);
  endpoint.searchParams.set("q", "bus stop");
  endpoint.searchParams.set("format", "jsonv2");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("extratags", "1");
  endpoint.searchParams.set("limit", "20");
  endpoint.searchParams.set("countrycodes", "mx");
  endpoint.searchParams.set("viewbox", `${longitude - lonDelta},${latitude + latDelta},${longitude + lonDelta},${latitude - latDelta}`);
  endpoint.searchParams.set("bounded", "1");
  const upstream = await fetch(endpoint, {
    headers: {
      "User-Agent": "UtBer/1.0 (public transit beta; mapped bus stops)",
      "Accept-Language": "es-MX,es;q=0.9",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!upstream.ok) throw new Error("El buscador geográfico de OpenStreetMap no está disponible.");
  const results = await upstream.json();
  return results.filter((place) => ["bus_stop", "bus_station"].includes(String(place.type))).map((place) => ({
    id: `osm-${place.osm_type || "place"}-${place.osm_id || place.place_id}`,
    name: String(place.display_name || "Parada de autobús"),
    latitude: Number(place.lat),
    longitude: Number(place.lon),
    kind: place.type === "bus_station" ? "Terminal" : "Parada de autobús",
    shelter: place.extratags?.shelter === "yes",
    bench: place.extratags?.bench === "yes",
    network: place.extratags?.network || place.extratags?.operator || null,
  })).filter((stop) => Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude));
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    });
    response.end();
    return;
  }

  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const path = url.pathname;

  if (request.method === "GET" && path === "/api/health") {
    sendJson(response, 200, { ok: true, service: "utber-api" });
    return;
  }
  if (request.method === "GET" && path === "/api/session") {
    const session = await getSession(request);
    if (!session) {
      sendJson(response, 401, { message: "La sesión ya no es válida." });
      return;
    }
    const account = await getAccountByEmail(session.email);
    if (!account) {
      sendJson(response, 401, { message: "La sesión ya no es válida." });
      return;
    }
    sendJson(response, 200, { user: publicUser(account) });
    return;
  }
  if (request.method === "GET" && path === "/api/routes") {
    const rows = await sbRequest("routes", { query: "order=number.asc" });
    sendJson(response, 200, { routes: rows.map(mapRoute), updatedAt: new Date().toISOString() });
    return;
  }
  if (request.method === "GET" && path === "/api/snapshot") {
    const [routeRows, unitRows, driverRows] = await Promise.all([
      sbRequest("routes", { query: "order=number.asc" }),
      sbRequest("units", { query: "order=label.asc" }),
      sbRequest("drivers", { query: "order=name.asc" }),
    ]);
    const routes = routeRows.map(mapRoute);
    sendJson(response, 200, {
      routes,
      units: unitRows.map(mapUnit),
      drivers: driverRows.map(mapDriver),
      enabledRoutes: routes.filter((route) => route.active).map((route) => route.number),
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  if (request.method === "GET" && path === "/api/reviews") {
    const routeNumber = String(url.searchParams.get("route") || "");
    const filter = routeNumber ? `route_number=eq.${encodeURIComponent(routeNumber)}&` : "";
    const rows = await sbRequest("route_reviews", {
      query: `${filter}order=created_at.desc&limit=30`,
    });
    const summary = routeNumber ? await reviewSummary(routeNumber) : null;
    sendJson(response, 200, { reviews: rows.map(mapReview), summary });
    return;
  }

  if (request.method === "POST" && path === "/api/reviews") {
    const session = await requireSession(request, response, "user");
    if (!session) return;
    try {
      const body = await readBody(request);
      const routeNumber = String(body.routeNumber || "");
      const rating = Number(body.rating);
      const routeRows = await sbRequest("routes", {
        query: `select=number&number=eq.${encodeURIComponent(routeNumber)}&limit=1`,
      });
      if (!routeRows.length || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        sendJson(response, 400, { message: "Selecciona una ruta y una calificación del 1 al 5." });
        return;
      }
      const inserted = await sbRequest("route_reviews", {
        method: "POST",
        prefer: "return=representation",
        body: {
          route_number: routeNumber,
          account_id: session.id,
          rating,
          comment: String(body.comment || "").trim().slice(0, 220),
          author: String(body.author || "Pasajero").trim().slice(0, 60),
        },
      });
      sendJson(response, 201, { review: mapReview(inserted[0]), summary: await reviewSummary(routeNumber) });
    } catch (error) {
      sendJson(response, 400, { message: error instanceof Error ? error.message : "No se pudo guardar la opinión." });
    }
    return;
  }

  if (request.method === "GET" && path === "/api/maps/search") {
    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 3 || query.length > 100) {
      sendJson(response, 400, { message: "Escribe un destino de entre 3 y 100 caracteres." });
      return;
    }
    const requestedLatitude = Number(url.searchParams.get("lat"));
    const requestedLongitude = Number(url.searchParams.get("lon"));
    const center = Number.isFinite(requestedLatitude) && Math.abs(requestedLatitude) <= 90
      && Number.isFinite(requestedLongitude) && Math.abs(requestedLongitude) <= 180
      ? { latitude: requestedLatitude, longitude: requestedLongitude }
      : { latitude: 18.8667, longitude: -97.7167 };
    const cacheKey = `${query.toLocaleLowerCase("es-MX")}:${center.latitude.toFixed(2)},${center.longitude.toFixed(2)}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      sendJson(response, 200, { places: cached.places });
      return;
    }
    await acquireNominatimSlot();
    try {
      const endpoint = new URL(nominatimSearchUrl);
      endpoint.searchParams.set("q", query);
      endpoint.searchParams.set("format", "jsonv2");
      endpoint.searchParams.set("addressdetails", "1");
      endpoint.searchParams.set("limit", "5");
      endpoint.searchParams.set("countrycodes", "mx");
      const latDelta = 25000 / 111320;
      const lonDelta = 25000 / (111320 * Math.max(0.2, Math.cos(center.latitude * Math.PI / 180)));
      endpoint.searchParams.set("viewbox", `${center.longitude - lonDelta},${center.latitude + latDelta},${center.longitude + lonDelta},${center.latitude - latDelta}`);
      endpoint.searchParams.set("bounded", "1");
      const upstream = await fetch(endpoint, {
        headers: {
          "User-Agent": "UtBer/1.0 (public transit beta; map search)",
          "Accept-Language": "es-MX,es;q=0.9",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) throw new Error("El buscador de mapas no está disponible en este momento.");
      const results = await upstream.json();
      const places = results.map((place) => ({
        id: String(place.place_id),
        name: String(place.display_name || "Lugar sin nombre"),
        latitude: Number(place.lat),
        longitude: Number(place.lon),
        type: String(place.type || place.class || "lugar"),
      })).filter((place) => Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
      places.sort((a, b) => distanceMeters(center.latitude, center.longitude, a.latitude, a.longitude)
        - distanceMeters(center.latitude, center.longitude, b.latitude, b.longitude));
      geocodeCache.set(cacheKey, { places, expiresAt: Date.now() + 5 * 60 * 1000 });
      sendJson(response, 200, { places });
    } catch (error) {
      sendJson(response, 502, { message: error instanceof Error ? error.message : "No se pudo buscar el lugar." });
    }
    return;
  }

  if (request.method === "GET" && path === "/api/maps/stops") {
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lon"));
    const requestedRadius = Number(url.searchParams.get("radius") || 1800);
    const radius = Number.isFinite(requestedRadius) ? Math.min(3000, Math.max(250, requestedRadius)) : 1800;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      sendJson(response, 400, { message: "El punto de búsqueda de paradas no es válido." });
      return;
    }
    const cacheKey = `${latitude.toFixed(3)}:${longitude.toFixed(3)}:${radius}`;
    const cached = busStopsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      sendJson(response, 200, { stops: cached.stops, source: cached.source || "OpenStreetMap", updatedAt: cached.updatedAt });
      return;
    }
    let partialStops = null;
    try {
      partialStops = await searchMappedBusStops(latitude, longitude, radius);
      if (partialStops.length) {
        const updatedAt = new Date().toISOString();
        const source = "OpenStreetMap (búsqueda parcial)";
        busStopsCache.set(cacheKey, { stops: partialStops, source, updatedAt, expiresAt: Date.now() + 10 * 60 * 1000 });
        sendJson(response, 200, { stops: partialStops, source, updatedAt });
        return;
      }
    } catch {
      // Try the complete tag query below if the geocoder cannot find nearby stops.
    }
    try {
      const query = `[out:json][timeout:6];(nwr(around:${radius},${latitude},${longitude})["highway"="bus_stop"];nwr(around:${radius},${latitude},${longitude})["public_transport"="platform"]["bus"~"yes|designated"];nwr(around:${radius},${latitude},${longitude})["amenity"="bus_station"];);out center tags;`;
      const upstream = await fetch(overpassUrl, {
        method: "POST",
        headers: {
          "User-Agent": "UtBer/1.0 (public transit beta; mapped bus stops)",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) throw new Error("La consulta de paradas de OpenStreetMap no está disponible ahora.");
      const result = await upstream.json();
      const stops = (result.elements || []).map((element) => {
        const tags = element.tags || {};
        const latitude = Number(element.lat ?? element.center?.lat);
        const longitude = Number(element.lon ?? element.center?.lon);
        const station = tags.amenity === "bus_station";
        return {
          id: `osm-${element.type}-${element.id}`,
          name: String(tags.name || tags.ref || (station ? "Terminal de autobuses" : "Parada de autobús")),
          latitude,
          longitude,
          kind: station ? "Terminal" : "Parada de autobús",
          shelter: tags.shelter === "yes",
          bench: tags.bench === "yes",
          network: tags.network || tags.operator || null,
        };
      }).filter((stop) => Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude));
      const uniqueStops = [...new Map(stops.map((stop) => [stop.id, stop])).values()];
      const updatedAt = new Date().toISOString();
      busStopsCache.set(cacheKey, { stops: uniqueStops, source: "OpenStreetMap", updatedAt, expiresAt: Date.now() + 10 * 60 * 1000 });
      sendJson(response, 200, { stops: uniqueStops, source: "OpenStreetMap", updatedAt });
    } catch (error) {
      try {
        const stops = partialStops ?? await searchMappedBusStops(latitude, longitude, radius);
        const updatedAt = new Date().toISOString();
        busStopsCache.set(cacheKey, { stops, source: "OpenStreetMap (búsqueda parcial)", updatedAt, expiresAt: Date.now() + 10 * 60 * 1000 });
        sendJson(response, 200, { stops, source: "OpenStreetMap (búsqueda parcial)", updatedAt });
      } catch (fallbackError) {
        sendJson(response, 502, { message: fallbackError instanceof Error ? fallbackError.message : "No se pudieron cargar las paradas cercanas." });
      }
    }
    return;
  }

  if (request.method === "GET" && path === "/api/maps/transit-routes") {
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lon"));
    const requestedRadius = Number(url.searchParams.get("radius") || 12000);
    const radius = Number.isFinite(requestedRadius) ? Math.min(25000, Math.max(1000, requestedRadius)) : 12000;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      sendJson(response, 400, { message: "El punto de búsqueda de rutas no es válido." });
      return;
    }
    const cacheKey = `${latitude.toFixed(3)}:${longitude.toFixed(3)}:${radius}`;
    const cached = mappedRoutesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      sendJson(response, 200, { routes: cached.routes, source: "OpenStreetMap", updatedAt: cached.updatedAt });
      return;
    }
    try {
      const query = `[out:json][timeout:8];relation(around:${radius},${latitude},${longitude})["type"="route"]["route"~"^(bus|minibus|trolleybus|share_taxi)$"];out tags center;`;
      const upstream = await fetch(overpassUrl, {
        method: "POST",
        headers: {
          "User-Agent": "UtBer/1.0 (public transit beta; mapped transit routes)",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) throw new Error("La consulta de rutas de OpenStreetMap no está disponible ahora.");
      const result = await upstream.json();
      const routes = (result.elements || []).map((element) => {
        const tags = element.tags || {};
        return {
          id: `osm-relation-${element.id}`,
          name: String(tags.name || tags.ref || `Ruta mapeada ${element.id}`),
          ref: String(tags.ref || ""),
          operator: String(tags.operator || ""),
          network: String(tags.network || ""),
          mode: String(tags.route || "bus"),
          osmUrl: `https://www.openstreetmap.org/relation/${element.id}`,
        };
      });
      const updatedAt = new Date().toISOString();
      mappedRoutesCache.set(cacheKey, { routes, updatedAt, expiresAt: Date.now() + 10 * 60 * 1000 });
      sendJson(response, 200, { routes, source: "OpenStreetMap", updatedAt });
    } catch (error) {
      sendJson(response, 502, { message: error instanceof Error ? error.message : "No se pudieron cargar las rutas mapeadas." });
    }
    return;
  }

  if (request.method === "GET" && path === "/api/maps/traffic") {
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lon"));
    const radius = Math.min(5000, Math.max(100, Number(url.searchParams.get("radius") || 2500)));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      sendJson(response, 400, { message: "El punto de búsqueda de reportes no es válido." });
      return;
    }
    const cutoffIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const rows = await sbRequest("traffic_reports", {
      query: `reported_at=gte.${encodeURIComponent(cutoffIso)}&order=reported_at.desc`,
    });
    const reports = rows
      .map(mapTrafficReport)
      .filter((report) => distanceMeters(latitude, longitude, report.latitude, report.longitude) <= radius);
    sendJson(response, 200, { reports });
    return;
  }

  if (request.method === "POST" && path === "/api/maps/traffic") {
    const session = await requireSession(request, response);
    if (!session) return;
    try {
      const body = await readBody(request);
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      const levels = ["fluido", "lento", "congestionado"];
      if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || !levels.includes(body.level)) {
        sendJson(response, 400, { message: "El reporte de tráfico no es válido." });
        return;
      }
      const inserted = await sbRequest("traffic_reports", {
        method: "POST",
        prefer: "return=representation",
        body: {
          account_id: session.id,
          latitude,
          longitude,
          level: body.level,
          label: String(body.label || "Punto del mapa").slice(0, 90),
        },
      });
      sendJson(response, 201, { report: mapTrafficReport(inserted[0]) });
    } catch (error) {
      sendJson(response, 400, { message: error instanceof Error ? error.message : "No se pudo guardar el reporte." });
    }
    return;
  }

  if (request.method === "GET" && path === "/api/maps/route") {
    const coordinates = ["fromLat", "fromLon", "toLat", "toLon"].map((key) => Number(url.searchParams.get(key)));
    const [fromLat, fromLon, toLat, toLon] = coordinates;
    const valid = coordinates.every(Number.isFinite)
      && Math.abs(fromLat) <= 90 && Math.abs(toLat) <= 90
      && Math.abs(fromLon) <= 180 && Math.abs(toLon) <= 180;
    if (!valid) {
      sendJson(response, 400, { message: "Las coordenadas del trayecto no son válidas." });
      return;
    }
    try {
      const coordinatesPath = `${fromLon},${fromLat};${toLon},${toLat}`;
      const endpoint = `${osrmBaseUrl}/route/v1/driving/${coordinatesPath}?overview=full&geometries=geojson&steps=false`;
      const upstream = await fetch(endpoint, {
        headers: { "User-Agent": "UtBer/1.0 (public transit beta; road routing)", Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) throw new Error("El servicio de rutas por calles no está disponible.");
      const result = await upstream.json();
      const route = result.routes?.[0];
      if (result.code !== "Ok" || !route?.geometry?.coordinates?.length) {
        sendJson(response, 404, { message: "No encontramos un trayecto por calles para esos puntos." });
        return;
      }
      sendJson(response, 200, {
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        geometry: route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
      });
    } catch (error) {
      sendJson(response, 502, { message: error instanceof Error ? error.message : "No se pudo calcular el trayecto." });
    }
    return;
  }

  try {
    if (request.method === "POST" && path === "/api/trips/start") {
      const session = await requireSession(request, response, "driver");
      if (!session) return;
      const body = await readBody(request);
      const routeRows = await sbRequest("routes", {
        query: `select=number&number=eq.${encodeURIComponent(String(body.routeNumber || ""))}&limit=1`,
      });
      if (!routeRows.length) return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      const routeNumber = routeRows[0].number;
      let unit = await findUnit(body.unitId || body.unitLabel);
      const patch = {
        route_number: routeNumber,
        active: true,
        live: true,
        trip_active: true,
        location_sharing: true,
        driver_email: session.email,
      };
      if (body.unitLabel) patch.label = body.unitLabel;
      if (Number.isFinite(body.latitude) && Number.isFinite(body.longitude)) {
        patch.latitude = body.latitude;
        patch.longitude = body.longitude;
      }
      if (!unit) {
        const created = await sbRequest("units", {
          method: "POST",
          prefer: "return=representation",
          body: {
            id: body.unitId || randomUUID(),
            label: body.unitLabel || `${routeNumber}-01`,
            eta: 1,
            occupancy: "Media",
            ...patch,
          },
        });
        unit = mapUnit(created[0]);
      } else {
        const updated = await sbRequest("units", {
          method: "PATCH",
          query: `id=eq.${encodeURIComponent(unit.id)}`,
          prefer: "return=representation",
          body: patch,
        });
        unit = mapUnit(updated[0]);
      }
      sendJson(response, 200, { ok: true, unit });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/location") {
      if (!(await requireSession(request, response, "driver"))) return;
      const body = await readBody(request);
      const unit = await findUnit(body.unitLabel);
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad del recorrido." });
      if (!Number.isFinite(body.latitude) || !Number.isFinite(body.longitude)) {
        return sendJson(response, 400, { message: "Coordenadas no válidas." });
      }
      const updated = await sbRequest("units", {
        method: "PATCH",
        query: `id=eq.${encodeURIComponent(unit.id)}`,
        prefer: "return=representation",
        body: {
          latitude: body.latitude,
          longitude: body.longitude,
          live: true,
          trip_active: true,
          location_sharing: true,
          active: true,
        },
      });
      sendJson(response, 200, { ok: true, updatedAt: updated[0]?.updated_at || new Date().toISOString() });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/visibility") {
      const session = await requireSession(request, response, "driver");
      if (!session) return;
      const body = await readBody(request);
      const unit = await findUnit(body.unitLabel);
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad del recorrido." });
      const visible = body.visible !== false;
      const updated = await sbRequest("units", {
        method: "PATCH",
        query: `id=eq.${encodeURIComponent(unit.id)}`,
        prefer: "return=representation",
        body: {
          driver_email: session.email,
          trip_active: true,
          location_sharing: visible,
          live: visible,
        },
      });
      sendJson(response, 200, { ok: true, visible, unit: mapUnit(updated[0]) });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/incidents") {
      const session = await requireSession(request, response, "driver");
      if (!session) return;
      const body = await readBody(request);
      const type = String(body.type || "").trim().slice(0, 60);
      if (!type) return sendJson(response, 400, { message: "Selecciona un tipo de aviso." });
      const inserted = await sbRequest("driver_incidents", {
        method: "POST",
        prefer: "return=representation",
        body: {
          type,
          note: String(body.note || "").trim().slice(0, 220),
          driver_email: session.email,
        },
      });
      sendJson(response, 201, { ok: true, incident: mapIncident(inserted[0]) });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/finish") {
      if (!(await requireSession(request, response, "driver"))) return;
      const body = await readBody(request);
      const unit = await findUnit(body.unitLabel);
      if (unit) {
        await sbRequest("units", {
          method: "PATCH",
          query: `id=eq.${encodeURIComponent(unit.id)}`,
          body: { live: false, trip_active: false, location_sharing: false },
        });
      }
      sendJson(response, 200, { ok: true });
      return;
    }

    const publicUnitPath = path.match(/^\/api\/units\/([^/]+)$/);
    if (publicUnitPath && request.method === "PATCH") {
      if (!(await requireSession(request, response))) return;
      const unit = await findUnit(decodeURIComponent(publicUnitPath[1]));
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad." });
      const body = await readBody(request);
      if (!["Baja", "Media", "Alta"].includes(body.occupancy)) {
        return sendJson(response, 400, { message: "El aforo no es válido." });
      }
      const updated = await sbRequest("units", {
        method: "PATCH",
        query: `id=eq.${encodeURIComponent(unit.id)}`,
        prefer: "return=representation",
        body: { occupancy: body.occupancy },
      });
      sendJson(response, 200, { ok: true, unit: mapUnit(updated[0]) });
      return;
    }

    const adminPath = path.startsWith("/api/admin/");
    if (adminPath && !(await requireSession(request, response, "admin"))) return;

    if (request.method === "POST" && path === "/api/admin/driver-accounts") {
      const body = await readBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const routeNumber = String(body.routeNumber || "");
      if (name.length < 3 || !email.includes("@") || !meetsPasswordPolicy(password)) {
        return sendJson(response, 400, { message: "Revisa el nombre, el correo y los requisitos de la contraseña." });
      }
      const existing = await getAccountByEmail(email);
      if (existing) return sendJson(response, 409, { message: "Ya existe una cuenta con ese correo." });
      const routeRows = await sbRequest("routes", {
        query: `select=number&number=eq.${encodeURIComponent(routeNumber)}&limit=1`,
      });
      if (!routeRows.length) return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      const insertedAccounts = await sbRequest("accounts", {
        method: "POST",
        prefer: "return=representation",
        body: { name, email, password_hash: password, role: "driver" },
      });
      const account = insertedAccounts[0];
      const insertedDrivers = await sbRequest("drivers", {
        method: "POST",
        prefer: "return=representation",
        body: { id: account.id, account_id: account.id, name, email, route_number: routeNumber, active: false },
      });
      sendJson(response, 201, { user: publicUser(account), driver: mapDriver(insertedDrivers[0]) });
      return;
    }

    const unitPath = path.match(/^\/api\/admin\/units\/([^/]+)$/);
    if (unitPath && request.method === "PATCH") {
      const unit = await findUnit(decodeURIComponent(unitPath[1]));
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad." });
      const body = await readBody(request);
      const patch = {};
      if (typeof body.active === "boolean") patch.active = body.active;
      if (["Baja", "Media", "Alta"].includes(body.occupancy)) patch.occupancy = body.occupancy;
      if (typeof body.label === "string" && body.label.trim()) patch.label = body.label.trim();
      if (typeof body.routeNumber === "string") {
        const routeRows = await sbRequest("routes", { query: `select=number&number=eq.${encodeURIComponent(body.routeNumber)}&limit=1` });
        if (!routeRows.length) return sendJson(response, 400, { message: "Selecciona una ruta válida." });
        patch.route_number = body.routeNumber;
      }
      const updated = Object.keys(patch).length
        ? await sbRequest("units", {
            method: "PATCH",
            query: `id=eq.${encodeURIComponent(unit.id)}`,
            prefer: "return=representation",
            body: patch,
          })
        : null;
      sendJson(response, 200, { ok: true, unit: updated ? mapUnit(updated[0]) : unit });
      return;
    }
    if (unitPath && request.method === "DELETE") {
      await sbRequest("units", {
        method: "DELETE",
        query: `id=eq.${encodeURIComponent(decodeURIComponent(unitPath[1]))}`,
      });
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && path === "/api/admin/units") {
      const body = await readBody(request);
      const routeRows = await sbRequest("routes", {
        query: `select=number&number=eq.${encodeURIComponent(String(body.routeNumber || ""))}&limit=1`,
      });
      if (!routeRows.length) {
        return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      }
      const countRows = await sbRequest("units", { query: "select=id" });
      const inserted = await sbRequest("units", {
        method: "POST",
        prefer: "return=representation",
        body: {
          id: body.id || randomUUID(),
          route_number: body.routeNumber,
          label: body.label || `${body.routeNumber}-${countRows.length + 1}`,
          eta: Number(body.eta) || 10,
          occupancy: ["Baja", "Media", "Alta"].includes(body.occupancy) ? body.occupancy : "Media",
          active: body.active !== false,
          live: false,
        },
      });
      sendJson(response, 201, { ok: true, unit: mapUnit(inserted[0]) });
      return;
    }

    const routePath = path.match(/^\/api\/admin\/routes\/([^/]+)$/);
    if (routePath && request.method === "PATCH") {
      const routeNumber = decodeURIComponent(routePath[1]);
      const body = await readBody(request);
      const patch = {};
      if (typeof body.active === "boolean") patch.active = body.active;
      const updated = await sbRequest("routes", {
        method: "PATCH",
        query: `number=eq.${encodeURIComponent(routeNumber)}`,
        prefer: "return=representation",
        body: patch,
      });
      if (!updated.length) return sendJson(response, 404, { message: "No encontramos la ruta." });
      sendJson(response, 200, { ok: true, route: mapRoute(updated[0]) });
      return;
    }

    const driverPath = path.match(/^\/api\/admin\/drivers\/([^/]+)$/);
    const driverAccountPath = path.match(/^\/api\/admin\/driver-accounts\/([^/]+)$/);
    if (driverAccountPath && request.method === "PATCH") {
      const driverId = decodeURIComponent(driverAccountPath[1]);
      const body = await readBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const routeNumber = String(body.routeNumber || "");
      if (name.length < 3 || !email.includes("@")) {
        return sendJson(response, 400, { message: "Escribe un nombre y un correo válidos." });
      }
      const [existingDriver, routeRows] = await Promise.all([
        sbRequest("drivers", { query: `select=id&account_id=eq.${encodeURIComponent(driverId)}&limit=1` }),
        sbRequest("routes", { query: `select=number&number=eq.${encodeURIComponent(routeNumber)}&limit=1` }),
      ]);
      if (!existingDriver.length) return sendJson(response, 404, { message: "No encontramos la cuenta de chofer." });
      if (!routeRows.length) return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      const emailOwner = await getAccountByEmail(email);
      if (emailOwner && emailOwner.id !== driverId) return sendJson(response, 409, { message: "Ese correo ya pertenece a otra cuenta." });
      await sbRequest("accounts", {
        method: "PATCH",
        query: `id=eq.${encodeURIComponent(driverId)}`,
        body: { name, email },
      });
      const updated = await sbRequest("drivers", {
        method: "PATCH",
        query: `account_id=eq.${encodeURIComponent(driverId)}`,
        prefer: "return=representation",
        body: { name, email, route_number: routeNumber },
      });
      sendJson(response, 200, { driver: mapDriver(updated[0]) });
      return;
    }
    if (driverPath && request.method === "PATCH") {
      const driverId = decodeURIComponent(driverPath[1]);
      const body = await readBody(request);
      const patch = {};
      if (typeof body.active === "boolean") patch.active = body.active;
      const updated = await sbRequest("drivers", {
        method: "PATCH",
        query: `id=eq.${encodeURIComponent(driverId)}`,
        prefer: "return=representation",
        body: patch,
      });
      if (!updated.length) return sendJson(response, 404, { message: "No encontramos al conductor." });
      sendJson(response, 200, { ok: true, driver: mapDriver(updated[0]) });
      return;
    }
    if (driverPath && request.method === "DELETE") {
      await sbRequest("drivers", {
        method: "DELETE",
        query: `id=eq.${encodeURIComponent(decodeURIComponent(driverPath[1]))}`,
      });
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && path === "/api/admin/drivers") {
      const body = await readBody(request);
      if (typeof body.name !== "string" || !body.name.trim()) {
        return sendJson(response, 400, { message: "Escribe el nombre del conductor." });
      }
      const routeRows = await sbRequest("routes", {
        query: `select=number&number=eq.${encodeURIComponent(String(body.routeNumber || ""))}&limit=1`,
      });
      if (!routeRows.length) {
        return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      }
      const inserted = await sbRequest("drivers", {
        method: "POST",
        prefer: "return=representation",
        body: {
          id: body.id || randomUUID(),
          name: body.name.trim(),
          route_number: body.routeNumber,
          active: false,
        },
      });
      sendJson(response, 201, { ok: true, driver: mapDriver(inserted[0]) });
      return;
    }

    if (request.method === "POST" && path === "/api/login") {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase();
      const account = await getAccountByEmail(email);
      const role = account?.role || (["user", "driver"].includes(body.role) ? body.role : "user");
      const valid = account && account.role === role && account.password_hash === body.password;
      if (!valid) {
        sendJson(response, 401, { message: "Correo, contraseña o tipo de acceso incorrectos." });
        return;
      }
      sendJson(response, 200, { user: publicUser(account), token: await createSession(account) });
      return;
    }

    if (request.method === "POST" && path === "/api/register") {
      const body = await readBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = "user";
      if (name.length < 3 || !email.includes("@") || !meetsPasswordPolicy(password)) {
        sendJson(response, 400, { message: "La contraseña debe tener 8 caracteres, una minúscula, una mayúscula, un número y un símbolo." });
        return;
      }
      const existing = await getAccountByEmail(email);
      if (existing) {
        sendJson(response, 409, { message: "Ya existe una cuenta con ese correo." });
        return;
      }
      const inserted = await sbRequest("accounts", {
        method: "POST",
        prefer: "return=representation",
        body: { name, email, password_hash: password, role },
      });
      const account = inserted[0];
      sendJson(response, 201, { user: publicUser(account), token: await createSession(account) });
      return;
    }

  } catch (error) {
    sendJson(response, 400, { message: error instanceof Error ? error.message : "La solicitud no es válida." });
    return;
  }

  sendJson(response, 404, { message: "Ruta no encontrada." });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`UtBer API disponible en http://localhost:${port}`);
});
