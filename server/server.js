const http = require("node:http");
const { randomUUID } = require("node:crypto");

const port = Number(process.env.PORT || 4000);
const nominatimSearchUrl = process.env.NOMINATIM_SEARCH_URL || "https://nominatim.openstreetmap.org/search";
const overpassUrl = process.env.OVERPASS_URL || "https://ovp.dresel.systems/api-na/interpreter";
const osrmBaseUrl = (process.env.OSRM_BASE_URL || "https://router.project-osrm.org").replace(/\/$/, "");
const geocodeCache = new Map();
const busStopsCache = new Map();
const mappedRoutesCache = new Map();
const trafficReports = [];
const routeReviews = [];
const driverIncidents = [];
const adminAccount = { id: "admin-01", name: "Administración UtBer", email: "admin@utber.mx", password: "UtBer2026!", role: "admin" };
const accounts = new Map([
  ["conductor@utber.mx", { id: "driver-account-01", name: "Carlos Méndez", email: "conductor@utber.mx", password: "Conduce2026!", role: "driver" }],
]);
const sessions = new Map();
let lastGeocodeAt = 0;

const routes = [
  {
    number: "100",
    name: "Centro · Terminal Norte",
    detail: "Centro · Mercado · Avenida Universidad · Terminal",
    time: "3 min",
    status: "En camino",
    color: "#13B892",
    frequency: "7–10 min",
    fare: 8,
    stops: ["Centro", "Av. Universidad", "Mercado Municipal", "Terminal Norte"],
    active: true,
  },
  {
    number: "13",
    name: "Ramal Poniente",
    detail: "San Mateo · Centro · El Carmen · Poniente",
    time: "7 min",
    status: "Normal",
    color: "#FF795F",
    frequency: "12–15 min",
    fare: 8,
    stops: ["San Mateo", "Centro", "El Carmen", "Poniente"],
    active: true,
  },
  {
    number: "UT",
    name: "Centro Express",
    detail: "Centro · Hospital · Av. Universidad · Mercado",
    time: "5 min",
    status: "Normal",
    color: "#6484F7",
    frequency: "Cada 8 min",
    fare: 8,
    stops: ["Centro", "Hospital", "Av. Universidad", "Mercado"],
    active: true,
  },
];

const units = [
  { id: "u100-04", routeNumber: "100", label: "U-04", eta: 3, occupancy: "Media", active: true, live: false, tripActive: false, locationSharing: false },
  { id: "u100-12", routeNumber: "100", label: "U-12", eta: 9, occupancy: "Baja", active: true, live: false, tripActive: false, locationSharing: false },
  { id: "u13-22", routeNumber: "13", label: "13-22", eta: 7, occupancy: "Alta", active: true, live: false, tripActive: false, locationSharing: false },
  { id: "uut-04", routeNumber: "UT", label: "UT-04", eta: 5, occupancy: "Baja", active: true, live: false, tripActive: false, locationSharing: false },
];

const drivers = [
  { id: "driver-account-01", name: "Carlos Méndez", email: "conductor@utber.mx", routeNumber: "100", active: true, rating: 4.9, trips: 128, vehicle: "Toyota Hiace 2022", bio: "Conducción local y trato respetuoso.", verified: true, avatarColor: "#6B5CFF" },
  { id: "driver-02", name: "Mariana López", email: "mariana@utber.mx", routeNumber: "13", active: false, rating: 4.8, trips: 94, vehicle: "Toyota Hiace 2021", bio: "Servicio puntual en la zona poniente.", verified: true, avatarColor: "#4A8DFF" },
];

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

function findUnit(idOrLabel) {
  return units.find((unit) => unit.id === idOrLabel || unit.label === idOrLabel);
}

function publicUser(account) {
  return { id: account.id, name: account.name, role: account.role, email: account.email };
}

function createSession(account) {
  const token = randomUUID();
  sessions.set(token, { id: account.id, role: account.role, email: account.email });
  return token;
}

function getSession(request) {
  const header = String(request.headers.authorization || "");
  if (!header.startsWith("Bearer ")) return null;
  return sessions.get(header.slice(7).trim()) || null;
}

function requireSession(request, response, role) {
  const session = getSession(request);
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

function reviewSummary(routeNumber) {
  const reviews = routeReviews.filter((review) => review.routeNumber === routeNumber);
  const average = reviews.length ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length : 0;
  return { average: Number(average.toFixed(1)), count: reviews.length };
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
    const session = getSession(request);
    if (!session) {
      sendJson(response, 401, { message: "La sesión ya no es válida." });
      return;
    }
    const account = session.email === adminAccount.email ? adminAccount : accounts.get(session.email);
    if (!account) {
      sendJson(response, 401, { message: "La sesión ya no es válida." });
      return;
    }
    sendJson(response, 200, { user: publicUser(account) });
    return;
  }
  if (request.method === "GET" && path === "/api/routes") {
    sendJson(response, 200, { routes, updatedAt: new Date().toISOString() });
    return;
  }
  if (request.method === "GET" && path === "/api/snapshot") {
    sendJson(response, 200, {
      routes,
      units: units.map((unit) => ({ ...unit })),
      drivers,
      enabledRoutes: routes.filter((route) => route.active).map((route) => route.number),
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  if (request.method === "GET" && path === "/api/reviews") {
    const routeNumber = String(url.searchParams.get("route") || "");
    const reviews = routeReviews.filter((review) => !routeNumber || review.routeNumber === routeNumber).slice(-30).reverse();
    const summary = routeNumber ? reviewSummary(routeNumber) : null;
    sendJson(response, 200, { reviews, summary });
    return;
  }

  if (request.method === "POST" && path === "/api/reviews") {
    const session = requireSession(request, response, "user");
    if (!session) return;
    try {
      const body = await readBody(request);
      const routeNumber = String(body.routeNumber || "");
      const rating = Number(body.rating);
      const route = routes.find((item) => item.number === routeNumber);
      if (!route || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        sendJson(response, 400, { message: "Selecciona una ruta y una calificación del 1 al 5." });
        return;
      }
      const review = {
        id: randomUUID(),
        routeNumber,
        rating,
        comment: String(body.comment || "").trim().slice(0, 220),
        author: String(body.author || "Pasajero").trim().slice(0, 60),
        createdAt: new Date().toISOString(),
      };
      routeReviews.push(review);
      sendJson(response, 201, { review, summary: reviewSummary(routeNumber) });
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
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (let index = trafficReports.length - 1; index >= 0; index--) {
      if (Date.parse(trafficReports[index].reportedAt) < cutoff) trafficReports.splice(index, 1);
    }
    const reports = trafficReports.filter((report) => distanceMeters(latitude, longitude, report.latitude, report.longitude) <= radius);
    sendJson(response, 200, { reports });
    return;
  }

  if (request.method === "POST" && path === "/api/maps/traffic") {
    if (!requireSession(request, response)) return;
    try {
      const body = await readBody(request);
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      const levels = ["fluido", "lento", "congestionado"];
      if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || !levels.includes(body.level)) {
        sendJson(response, 400, { message: "El reporte de tráfico no es válido." });
        return;
      }
      const report = {
        id: randomUUID(),
        latitude,
        longitude,
        level: body.level,
        label: String(body.label || "Punto del mapa").slice(0, 90),
        reportedAt: new Date().toISOString(),
      };
      trafficReports.push(report);
      sendJson(response, 201, { report });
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
      if (!requireSession(request, response, "driver")) return;
      const body = await readBody(request);
      const route = routes.find((item) => item.number === body.routeNumber);
      if (!route) return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      let unit = findUnit(body.unitId || body.unitLabel);
      if (!unit) {
        unit = {
          id: body.unitId || randomUUID(), routeNumber: route.number,
          label: body.unitLabel || `${route.number}-01`, eta: 1,
          occupancy: "Media", active: true, live: false,
        };
        units.push(unit);
      }
      unit.routeNumber = route.number;
      unit.label = body.unitLabel || unit.label;
      unit.active = true;
      unit.live = true;
      unit.tripActive = true;
      unit.locationSharing = true;
      unit.driverEmail = session.email;
      unit.updatedAt = new Date().toISOString();
      if (Number.isFinite(body.latitude) && Number.isFinite(body.longitude)) {
        unit.latitude = body.latitude;
        unit.longitude = body.longitude;
      }
      sendJson(response, 200, { ok: true, unit });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/location") {
      if (!requireSession(request, response, "driver")) return;
      const body = await readBody(request);
      const unit = findUnit(body.unitLabel);
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad del recorrido." });
      if (!Number.isFinite(body.latitude) || !Number.isFinite(body.longitude)) {
        return sendJson(response, 400, { message: "Coordenadas no válidas." });
      }
      unit.latitude = body.latitude;
      unit.longitude = body.longitude;
      unit.live = true;
      unit.tripActive = true;
      unit.locationSharing = true;
      unit.active = true;
      unit.updatedAt = new Date().toISOString();
      sendJson(response, 200, { ok: true, updatedAt: unit.updatedAt });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/visibility") {
      const session = requireSession(request, response, "driver");
      if (!session) return;
      const body = await readBody(request);
      const unit = findUnit(body.unitLabel);
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad del recorrido." });
      const visible = body.visible !== false;
      unit.driverEmail = session.email;
      unit.tripActive = true;
      unit.locationSharing = visible;
      unit.live = visible;
      if (visible) unit.updatedAt = new Date().toISOString();
      sendJson(response, 200, { ok: true, visible, unit });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/incidents") {
      const session = requireSession(request, response, "driver");
      if (!session) return;
      const body = await readBody(request);
      const type = String(body.type || "").trim().slice(0, 60);
      if (!type) return sendJson(response, 400, { message: "Selecciona un tipo de aviso." });
      const incident = { id: randomUUID(), type, note: String(body.note || "").trim().slice(0, 220), driverEmail: session.email, createdAt: new Date().toISOString() };
      driverIncidents.push(incident);
      sendJson(response, 201, { ok: true, incident });
      return;
    }
    if (request.method === "POST" && path === "/api/trips/finish") {
      if (!requireSession(request, response, "driver")) return;
      const body = await readBody(request);
      const unit = findUnit(body.unitLabel);
      if (unit) {
        unit.live = false;
        unit.tripActive = false;
        unit.locationSharing = false;
        unit.updatedAt = new Date().toISOString();
      }
      sendJson(response, 200, { ok: true });
      return;
    }

    const publicUnitPath = path.match(/^\/api\/units\/([^/]+)$/);
    if (publicUnitPath && request.method === "PATCH") {
      if (!requireSession(request, response)) return;
      const unit = findUnit(decodeURIComponent(publicUnitPath[1]));
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad." });
      const body = await readBody(request);
      if (!["Baja", "Media", "Alta"].includes(body.occupancy)) {
        return sendJson(response, 400, { message: "El aforo no es válido." });
      }
      unit.occupancy = body.occupancy;
      sendJson(response, 200, { ok: true, unit });
      return;
    }

    const adminPath = path.startsWith("/api/admin/");
    if (adminPath && !requireSession(request, response, "admin")) return;

    const unitPath = path.match(/^\/api\/admin\/units\/([^/]+)$/);
    if (unitPath && request.method === "PATCH") {
      const unit = findUnit(decodeURIComponent(unitPath[1]));
      if (!unit) return sendJson(response, 404, { message: "No encontramos la unidad." });
      const body = await readBody(request);
      if (typeof body.active === "boolean") unit.active = body.active;
      if (["Baja", "Media", "Alta"].includes(body.occupancy)) unit.occupancy = body.occupancy;
      sendJson(response, 200, { ok: true, unit });
      return;
    }
    if (unitPath && request.method === "DELETE") {
      const index = units.findIndex((unit) => unit.id === decodeURIComponent(unitPath[1]));
      if (index >= 0) units.splice(index, 1);
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && path === "/api/admin/units") {
      const body = await readBody(request);
      if (!routes.some((route) => route.number === body.routeNumber)) {
        return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      }
      const unit = {
        id: body.id || randomUUID(), routeNumber: body.routeNumber,
        label: body.label || `${body.routeNumber}-${units.length + 1}`,
        eta: Number(body.eta) || 10,
        occupancy: ["Baja", "Media", "Alta"].includes(body.occupancy) ? body.occupancy : "Media",
        active: body.active !== false, live: false,
      };
      units.push(unit);
      sendJson(response, 201, { ok: true, unit });
      return;
    }

    const routePath = path.match(/^\/api\/admin\/routes\/([^/]+)$/);
    if (routePath && request.method === "PATCH") {
      const route = routes.find((item) => item.number === decodeURIComponent(routePath[1]));
      if (!route) return sendJson(response, 404, { message: "No encontramos la ruta." });
      const body = await readBody(request);
      if (typeof body.active === "boolean") route.active = body.active;
      sendJson(response, 200, { ok: true, route });
      return;
    }

    const driverPath = path.match(/^\/api\/admin\/drivers\/([^/]+)$/);
    if (driverPath && request.method === "PATCH") {
      const driver = drivers.find((item) => item.id === decodeURIComponent(driverPath[1]));
      if (!driver) return sendJson(response, 404, { message: "No encontramos al conductor." });
      const body = await readBody(request);
      if (typeof body.active === "boolean") driver.active = body.active;
      sendJson(response, 200, { ok: true, driver });
      return;
    }
    if (driverPath && request.method === "DELETE") {
      const index = drivers.findIndex((item) => item.id === decodeURIComponent(driverPath[1]));
      if (index >= 0) drivers.splice(index, 1);
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && path === "/api/admin/drivers") {
      const body = await readBody(request);
      if (typeof body.name !== "string" || !body.name.trim()) {
        return sendJson(response, 400, { message: "Escribe el nombre del conductor." });
      }
      if (!routes.some((route) => route.number === body.routeNumber)) {
        return sendJson(response, 400, { message: "Selecciona una ruta válida." });
      }
      const driver = { id: body.id || randomUUID(), name: body.name.trim(), routeNumber: body.routeNumber, active: false };
      drivers.push(driver);
      sendJson(response, 201, { ok: true, driver });
      return;
    }

    if (request.method === "POST" && path === "/api/login") {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase();
      const account = email === adminAccount.email ? adminAccount : accounts.get(email);
      const role = account?.role || (["user", "driver"].includes(body.role) ? body.role : "user");
      const valid = account && account.role === role && account.password === body.password;
      if (!valid) {
        sendJson(response, 401, { message: "Correo, contraseña o tipo de acceso incorrectos." });
        return;
      }
      sendJson(response, 200, { user: publicUser(account), token: createSession(account) });
      return;
    }

    if (request.method === "POST" && path === "/api/register") {
      const body = await readBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "driver" ? "driver" : "user";
      if (name.length < 3 || !email.includes("@") || !meetsPasswordPolicy(password)) {
        sendJson(response, 400, { message: "La contraseña debe tener 8 caracteres, una minúscula, una mayúscula, un número y un símbolo." });
        return;
      }
      if (email === adminAccount.email || accounts.has(email)) {
        sendJson(response, 409, { message: "Ya existe una cuenta con ese correo." });
        return;
      }
      const account = { id: randomUUID(), name, email, password, role };
      accounts.set(email, account);
      sendJson(response, 201, { user: publicUser(account), token: createSession(account) });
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
