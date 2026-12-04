import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";

export type Route = {
  number: string;
  name: string;
  detail: string;
  time: string;
  status: string;
  color: string;
};

export type AuthRole = "user" | "driver" | "admin";
export type AuthUser = { name: string; role: AuthRole; email: string };

export const fallbackRoutes: Route[] = [
  {
    number: "100",
    name: "Centro · Terminal Norte",
    detail: "Centro · Mercado · Avenida Universidad · Terminal",
    time: "3 min",
    status: "En camino",
    color: "#13B892",
  },
  {
    number: "13",
    name: "Ramal Poniente",
    detail: "San Mateo · Centro · El Carmen · Poniente",
    time: "7 min",
    status: "Normal",
    color: "#FF795F",
  },
  {
    number: "UT",
    name: "Centro Express",
    detail: "Centro · Hospital · Av. Universidad · Mercado",
    time: "5 min",
    status: "Normal",
    color: "#6484F7",
  },
];

const fallbackLanHost = process.env.EXPO_PUBLIC_API_HOST || "192.168.0.123";

function isVirtualNetworkUrl(value: unknown) {
  if (typeof value !== "string" || !value) return false;
  try {
    const hostname = new URL(value.includes("://") ? value : `http://${value}`).hostname;
    return /^172\.(1[7-9]|2\d|3[01])\./.test(hostname);
  } catch {
    return false;
  }
}

const rawConfiguredApiUrl = process.env.EXPO_PUBLIC_API_URL;
const configuredApiUrl = isVirtualNetworkUrl(rawConfiguredApiUrl) ? undefined : rawConfiguredApiUrl;
const rawBundledApiUrl = Constants.expoConfig?.extra?.apiUrl;
const bundledApiUrl = isVirtualNetworkUrl(rawBundledApiUrl) ? undefined : rawBundledApiUrl;

function expoLanHost() {
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return null;
  try {
    const host = new URL(hostUri.includes("://") ? hostUri : `http://${hostUri}`).hostname;
    const privateIpv4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
    return privateIpv4.test(host) ? host : null;
  } catch {
    return null;
  }
}

function webApiBase() {
  if (typeof window === "undefined") return "http://127.0.0.1:4000";
  if (process.env.NODE_ENV !== "production") {
    const hostname = window.location.hostname === "localhost" ? "127.0.0.1" : window.location.hostname;
    return `${window.location.protocol}//${hostname}:4000`;
  }
  return "";
}

const discoveredLanHost = expoLanHost();
const mobileLanHost = discoveredLanHost && !isVirtualNetworkUrl(`http://${discoveredLanHost}:4000`)
  ? discoveredLanHost
  : fallbackLanHost;
const apiUrl = configuredApiUrl !== undefined
  ? configuredApiUrl.replace(/\/$/, "")
  : typeof bundledApiUrl === "string" && bundledApiUrl.length > 0
    ? bundledApiUrl.replace(/\/$/, "")
  : Platform.OS === "web"
    ? webApiBase()
    : Device.isDevice
      ? `http://${mobileLanHost}:4000`
      : Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://localhost:4000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    let storedToken = "";
    if (typeof window !== "undefined") {
      try {
        const stored = JSON.parse(window.sessionStorage.getItem("utber.auth") || "null") as { token?: string } | null;
        storedToken = stored?.token || "";
      } catch {
        storedToken = "";
      }
    }
    response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(storedToken ? { Authorization: `Bearer ${storedToken}` } : {}),
        ...options?.headers,
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Error de red";
    throw new Error(`No se pudo conectar a la API en ${apiUrl || "la misma dirección de la app"}. ${reason}`);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "No se pudo conectar con UtBer.");
  }
  return response.json() as Promise<T>;
}

export type TransitSnapshot = {
  routes: (Route & { active: boolean; frequency?: string; fare?: number; stops?: string[] })[];
  units: {
    id: string;
    routeNumber: string;
    label: string;
    eta: number;
    occupancy: "Baja" | "Media" | "Alta";
    active: boolean;
    live?: boolean;
    latitude?: number;
    longitude?: number;
    updatedAt?: string;
  }[];
  drivers: { id: string; name: string; routeNumber: string; active: boolean }[];
  enabledRoutes: string[];
};

export async function getTransitSnapshot() {
  try {
    return await request<TransitSnapshot>("/api/snapshot");
  } catch {
    return null;
  }
}

export async function sendTransitUpdate(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
  try {
    await request(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function getRoutes() {
  try {
    const result = await request<{ routes: Route[] }>("/api/routes");
    return result.routes;
  } catch {
    return fallbackRoutes;
  }
}

export type MapPlace = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  type: string;
};

export type MapStop = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  kind: "Terminal" | "Parada de autobús";
  shelter?: boolean;
  bench?: boolean;
  network?: string | null;
};

export type TrafficReport = {
  id: string;
  latitude: number;
  longitude: number;
  level: "fluido" | "lento" | "congestionado";
  label: string;
  reportedAt: string;
};

export type MappedTransitRoute = {
  id: string;
  name: string;
  ref: string;
  operator: string;
  network: string;
  mode: string;
  osmUrl: string;
};

export type StreetRoute = {
  distanceMeters: number;
  durationSeconds: number;
  geometry: [number, number][];
};

export async function searchMapPlaces(query: string, around?: { latitude: number; longitude: number }) {
  const params = new URLSearchParams({ q: query });
  if (around) {
    params.set("lat", String(around.latitude));
    params.set("lon", String(around.longitude));
  }
  const result = await request<{ places: MapPlace[] }>(`/api/maps/search?${params.toString()}`);
  return result.places;
}

export async function getNearbyBusStops(point: { latitude: number; longitude: number }, radius = 1800) {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude), radius: String(radius) });
  const result = await request<{ stops: MapStop[]; source: string; updatedAt: string }>(`/api/maps/stops?${params.toString()}`);
  return result;
}

export async function getNearbyMappedRoutes(point: { latitude: number; longitude: number }, radius = 12000) {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude), radius: String(radius) });
  return request<{ routes: MappedTransitRoute[]; source: string; updatedAt: string }>(`/api/maps/transit-routes?${params.toString()}`);
}

export async function getTrafficReports(point: { latitude: number; longitude: number }, radius = 2500) {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude), radius: String(radius) });
  const result = await request<{ reports: TrafficReport[] }>(`/api/maps/traffic?${params.toString()}`);
  return result.reports;
}

export async function submitTrafficReport(report: Pick<TrafficReport, "latitude" | "longitude" | "level" | "label">) {
  return request<{ report: TrafficReport }>("/api/maps/traffic", {
    method: "POST",
    body: JSON.stringify(report),
  });
}

export async function getStreetRoute(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const params = new URLSearchParams({
    fromLat: String(from.latitude), fromLon: String(from.longitude),
    toLat: String(to.latitude), toLon: String(to.longitude),
  });
  return request<StreetRoute>(`/api/maps/route?${params.toString()}`);
}

export async function login(
  email: string,
  password: string,
  role: AuthRole,
) {
  return request<{
    user: AuthUser;
    token: string;
  }>("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password, role }),
  });
}

export async function getSession(token: string) {
  return request<{ user: AuthUser }>("/api/session", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  role: "user" | "driver";
}) {
  return request<{ user: AuthUser; token: string }>("/api/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function createDriverAccount(input: { name: string; email: string; password: string; routeNumber: string }) {
  return request<{ user: AuthUser; driver: TransitSnapshot["drivers"][number] }>("/api/admin/driver-accounts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateDriverAccount(id: string, input: { name: string; email: string; routeNumber: string }) {
  return request<{ driver: TransitSnapshot["drivers"][number] }>(`/api/admin/driver-accounts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
