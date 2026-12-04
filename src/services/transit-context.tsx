import React, { createContext, useContext, useMemo, useRef, useState } from "react";
import * as Location from "expo-location";
import { createDriverAccount as apiCreateDriverAccount, getSession, getTransitSnapshot, login as apiLogin, registerAccount, sendTransitUpdate, updateDriverAccount as apiUpdateDriverAccount } from "@/services/api";
import type { AuthRole, AuthUser } from "@/services/api";

export type TransitRoute = {
  number: string;
  name: string;
  detail: string;
  color: string;
  frequency: string;
  fare: number;
  stops: string[];
};

export type TransitUnit = {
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
};

export type Trip = {
  routeNumber: string;
  unitLabel: string;
  startedAt: number;
  latitude?: number;
  longitude?: number;
};

export type TransitNotice = {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
};

export type TransitDriver = {
  id: string;
  name: string;
  email?: string;
  routeNumber: string;
  active: boolean;
};

export const routes: TransitRoute[] = [
  {
    number: "100",
    name: "Centro · Terminal Norte",
    detail: "Centro · Mercado · Avenida Universidad · Terminal",
    color: "#13B892",
    frequency: "7–10 min",
    fare: 8,
    stops: ["Centro", "Av. Universidad", "Mercado Municipal", "Terminal Norte"],
  },
  {
    number: "13",
    name: "Ramal Poniente",
    detail: "San Mateo · Centro · El Carmen · Poniente",
    color: "#FF795F",
    frequency: "12–15 min",
    fare: 8,
    stops: ["San Mateo", "Centro", "El Carmen", "Poniente"],
  },
  {
    number: "UT",
    name: "Centro Express",
    detail: "Centro · Hospital · Av. Universidad · Mercado",
    color: "#6484F7",
    frequency: "Cada 8 min",
    fare: 8,
    stops: ["Centro", "Hospital", "Av. Universidad", "Mercado"],
  },
];

const initialUnits: TransitUnit[] = [
  { id: "u100-04", routeNumber: "100", label: "U-04", eta: 3, occupancy: "Media", active: true },
  { id: "u100-12", routeNumber: "100", label: "U-12", eta: 9, occupancy: "Baja", active: true },
  { id: "u13-22", routeNumber: "13", label: "13-22", eta: 7, occupancy: "Alta", active: true },
  { id: "uut-04", routeNumber: "UT", label: "UT-04", eta: 5, occupancy: "Baja", active: true },
];

type TransitContextValue = {
  authReady: boolean;
  authUser: (AuthUser & { token: string }) | null;
  signIn: (email: string, password: string, role: AuthRole) => Promise<AuthUser & { token: string }>;
  register: (input: { name: string; email: string; password: string; role: "user" | "driver" }) => Promise<AuthUser & { token: string }>;
  signOut: () => void;
  units: TransitUnit[];
  drivers: TransitDriver[];
  favoriteRoutes: string[];
  alerts: Record<string, number | null>;
  notices: TransitNotice[];
  trip: Trip | null;
  gpsSharing: boolean;
  serverConnected: boolean;
  enabledRoutes: string[];
  selectedRouteNumber: string;
  setSelectedRouteNumber: (routeNumber: string) => void;
  toggleFavorite: (routeNumber: string) => void;
  setRouteAlert: (routeNumber: string, minutes: number | null) => void;
  checkRoadEta: (routeNumber: string, unitLabel: string, minutes: number) => void;
  markNoticesRead: () => void;
  startTrip: (routeNumber: string, unitLabel: string, point?: { latitude: number; longitude: number }, shareGps?: boolean) => void;
  updateTripLocation: (point: { latitude: number; longitude: number }) => void;
  finishTrip: () => void;
  reportOccupancy: (unitId: string, occupancy: TransitUnit["occupancy"]) => void;
  addUnit: (routeNumber: string) => void;
  removeUnit: (unitId: string) => void;
  toggleUnit: (unitId: string) => void;
  updateUnit: (unitId: string, input: { label: string; routeNumber: string; occupancy: TransitUnit["occupancy"] }) => Promise<void>;
  toggleRoute: (routeNumber: string) => void;
  createDriverAccount: (input: { name: string; email: string; password: string; routeNumber: string }) => Promise<void>;
  updateDriverAccount: (id: string, input: { name: string; email: string; routeNumber: string }) => Promise<void>;
  removeDriver: (driverId: string) => void;
  toggleDriver: (driverId: string) => void;
};

const TransitContext = createContext<TransitContextValue | null>(null);

function getStoredAuth() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem("utber.auth");
    const parsed = stored ? JSON.parse(stored) as Partial<AuthUser & { token: string }> : null;
    if (!parsed?.token || !parsed.email || !parsed.name || !["user", "driver", "admin"].includes(parsed.role || "")) return null;
    return parsed as AuthUser & { token: string };
  } catch {
    return null;
  }
}

export function TransitProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<(AuthUser & { token: string }) | null>(getStoredAuth);
  const [authReady, setAuthReady] = useState(false);
  const [units, setUnits] = useState(initialUnits);
  const [drivers, setDrivers] = useState<TransitDriver[]>([
    { id: "driver-01", name: "Conductor de muestra 01", routeNumber: "100", active: true },
    { id: "driver-02", name: "Conductor de muestra 02", routeNumber: "13", active: false },
  ]);
  const [favoriteRoutes, setFavoriteRoutes] = useState<string[]>(["UT"]);
  const [alerts, setAlerts] = useState<Record<string, number | null>>({});
  const [trip, setTrip] = useState<Trip | null>(null);
  const [gpsSharing, setGpsSharing] = useState(false);
  const [serverConnected, setServerConnected] = useState(false);
  const [selectedRouteNumber, setSelectedRouteNumber] = useState("UT");
  const [enabledRoutes, setEnabledRoutes] = useState(routes.map((route) => route.number));
  const [notices, setNotices] = useState<TransitNotice[]>([
    {
      id: "welcome",
      title: "Tu movilidad, más simple",
      body: "Explora rutas, revisa la ocupación y guarda tu trayecto favorito.",
      time: "Hoy",
      read: false,
    },
    {
      id: "demo-data",
      title: "Datos de muestra activos",
      body: "Las unidades de ejemplo ayudan a recorrer la beta. El GPS real aparece al iniciar un viaje de conductor.",
      time: "Hoy",
      read: false,
    },
  ]);
  const firedAlerts = useRef<Record<string, number>>({});

  const saveSession = (session: AuthUser & { token: string }) => {
    setAuthUser(session);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("utber.auth", JSON.stringify(session));
      window.localStorage.removeItem("utber.auth");
    }
    return session;
  };

  React.useEffect(() => {
    let mounted = true;
    const restoreSession = async () => {
      const stored = getStoredAuth();
      if (!stored) {
        if (mounted) setAuthReady(true);
        return;
      }
      try {
        const result = await getSession(stored.token);
        if (mounted) saveSession({ ...result.user, token: stored.token });
      } catch (error) {
        // Keep the cached session during a temporary API outage, but discard a rejected token.
        if (error instanceof Error && error.message === "La sesión ya no es válida.") {
          if (mounted) {
            setAuthUser(null);
            if (typeof window !== "undefined") window.sessionStorage.removeItem("utber.auth");
          }
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    };
    void restoreSession();
    return () => {
      mounted = false;
    };
  }, []);

  const addNotice = (title: string, body: string) => {
    setNotices((current) => [
      { id: `${Date.now()}-${Math.random()}`, title, body, time: "Ahora", read: false },
      ...current,
    ]);
  };

  React.useEffect(() => {
    let mounted = true;
    const sync = async () => {
      const snapshot = await getTransitSnapshot();
      if (!mounted) return;
      setServerConnected(Boolean(snapshot));
      if (snapshot) {
        setUnits(snapshot.units);
        setDrivers(snapshot.drivers);
        setEnabledRoutes(snapshot.enabledRoutes);
      }
    };
    void sync();
    const poll = setInterval(() => { void sync(); }, 3000);
    return () => {
      mounted = false;
      clearInterval(poll);
    };
  }, []);

  React.useEffect(() => {
    if (!trip || !gpsSharing) return;
    let subscription: Location.LocationSubscription | null = null;
    let active = true;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 8 },
      (point) => {
        if (active) {
          const coordinates = { latitude: point.coords.latitude, longitude: point.coords.longitude };
          setTrip((current) => current ? { ...current, ...coordinates } : current);
          void sendTransitUpdate("/api/trips/location", "POST", { unitLabel: trip.unitLabel, routeNumber: trip.routeNumber, ...coordinates });
        }
      },
    ).then((watcher) => {
      if (active) subscription = watcher;
      else watcher.remove();
    }).catch(() => undefined);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [trip?.startedAt, gpsSharing]);

  const value = useMemo<TransitContextValue>(() => ({
    authReady,
    authUser,
    signIn: async (email, password, role) => {
      const result = await apiLogin(email, password, role);
      return saveSession({ ...result.user, token: result.token });
    },
    register: async (input) => {
      const result = await registerAccount(input);
      return saveSession({ ...result.user, token: result.token });
    },
    signOut: () => {
      setAuthUser(null);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("utber.auth");
        window.localStorage.removeItem("utber.auth");
      }
    },
    units,
    drivers,
    favoriteRoutes,
    alerts,
    notices,
    trip,
    gpsSharing,
    serverConnected,
    enabledRoutes,
    selectedRouteNumber,
    setSelectedRouteNumber,
    toggleFavorite: (routeNumber) => setFavoriteRoutes((current) => {
      const saved = current.includes(routeNumber);
      if (saved) return current.filter((number) => number !== routeNumber);
      addNotice("Trayecto guardado", `Ruta ${routeNumber} quedó en tus favoritas.`);
      return [...current, routeNumber];
    }),
    setRouteAlert: (routeNumber, minutes) => {
      setAlerts((current) => ({ ...current, [routeNumber]: minutes }));
      if (minutes === null) delete firedAlerts.current[routeNumber];
      addNotice(
        minutes === null ? "Alerta pausada" : "Alerta de llegada activada",
        minutes === null ? `Pausaste los avisos de la ruta ${routeNumber}.` : `Te avisaremos cuando una estimación por calles indique ${minutes} min o menos para la Ruta ${routeNumber}.`,
      );
    },
    checkRoadEta: (routeNumber, unitLabel, minutes) => {
      const threshold = alerts[routeNumber];
      const key = `${routeNumber}:${unitLabel}:${threshold}`;
      if (threshold === null || threshold === undefined || minutes > threshold || firedAlerts.current[key]) return;
      firedAlerts.current[key] = Date.now();
      addNotice("Tu combi está cerca", `La unidad ${unitLabel} de la Ruta ${routeNumber} está a unos ${minutes} min por calles. Es una estimación sin tráfico en vivo.`);
    },
    markNoticesRead: () => setNotices((current) => current.map((notice) => ({ ...notice, read: true }))),
    startTrip: (routeNumber, unitLabel, point, shareGps = false) => {
      setTrip({ routeNumber, unitLabel, startedAt: Date.now(), ...point });
      setGpsSharing(shareGps);
      setUnits((current) => current.map((unit) => unit.label === unitLabel
        ? { ...unit, active: true, live: shareGps, ...point, updatedAt: new Date().toISOString() }
        : unit));
      if (shareGps) {
        const unit = units.find((item) => item.label === unitLabel);
        void sendTransitUpdate("/api/trips/start", "POST", { unitId: unit?.id, routeNumber, unitLabel, ...point });
      }
      addNotice("Recorrido iniciado", shareGps
        ? `La unidad ${unitLabel} de la Ruta ${routeNumber} comparte su GPS en este dispositivo.`
        : `La unidad ${unitLabel} de la Ruta ${routeNumber} inició un recorrido de muestra sin compartir GPS.`);
    },
    updateTripLocation: (point) => setTrip((current) => current ? { ...current, ...point } : current),
    finishTrip: () => {
      if (trip && gpsSharing) void sendTransitUpdate("/api/trips/finish", "POST", { unitLabel: trip.unitLabel });
      if (trip) setUnits((current) => current.map((unit) => unit.label === trip.unitLabel
        ? { ...unit, live: false, updatedAt: new Date().toISOString() }
        : unit));
      setTrip(null);
      setGpsSharing(false);
      addNotice("Recorrido finalizado", "El GPS dejó de compartirse desde este dispositivo.");
    },
    reportOccupancy: (unitId, occupancy) => {
      setUnits((current) => current.map((unit) => unit.id === unitId ? { ...unit, occupancy } : unit));
      void sendTransitUpdate(`/api/units/${encodeURIComponent(unitId)}`, "PATCH", { occupancy });
      const unit = units.find((item) => item.id === unitId);
      if (unit) addNotice("Gracias por actualizar el viaje", `La unidad ${unit.label} ahora aparece con ocupación ${occupancy.toLowerCase()}.`);
    },
    addUnit: (routeNumber) => {
      const nextId = `unit-${Date.now()}`;
      const unit = {
        id: nextId,
        routeNumber,
        label: `${routeNumber}-${String(units.filter((item) => item.routeNumber === routeNumber).length + 1).padStart(2, "0")}`,
        eta: 10,
        occupancy: "Media",
        active: true,
      } as TransitUnit;
      setUnits((current) => [...current, unit]);
      void sendTransitUpdate("/api/admin/units", "POST", unit);
      addNotice("Unidad agregada", `Se agregó una unidad de prueba a la Ruta ${routeNumber}.`);
    },
    removeUnit: (unitId) => {
      setUnits((current) => current.filter((unit) => unit.id !== unitId));
      void sendTransitUpdate(`/api/admin/units/${encodeURIComponent(unitId)}`, "DELETE");
    },
    toggleUnit: (unitId) => {
      const unit = units.find((item) => item.id === unitId);
      if (!unit) return;
      const active = !unit.active;
      setUnits((current) => current.map((item) => item.id === unitId ? { ...item, active } : item));
      void sendTransitUpdate(`/api/admin/units/${encodeURIComponent(unitId)}`, "PATCH", { active });
    },
    updateUnit: async (unitId, input) => {
      const saved = await sendTransitUpdate(`/api/admin/units/${encodeURIComponent(unitId)}`, "PATCH", input);
      if (!saved) throw new Error("No se pudo guardar la unidad. Revisa la conexión e intenta de nuevo.");
      setUnits((current) => current.map((unit) => unit.id === unitId ? { ...unit, ...input } : unit));
    },
    toggleRoute: (routeNumber) => {
      const active = !enabledRoutes.includes(routeNumber);
      setEnabledRoutes((current) => active ? [...current, routeNumber] : current.filter((number) => number !== routeNumber));
      void sendTransitUpdate(`/api/admin/routes/${encodeURIComponent(routeNumber)}`, "PATCH", { active });
    },
    createDriverAccount: async (input) => {
      const result = await apiCreateDriverAccount(input);
      setDrivers((current) => [...current.filter((item) => item.id !== result.driver.id), result.driver]);
      addNotice("Cuenta de chofer creada", `${input.name} ya puede iniciar sesión con su correo.`);
    },
    updateDriverAccount: async (id, input) => {
      const result = await apiUpdateDriverAccount(id, input);
      setDrivers((current) => current.map((item) => item.id === id ? result.driver : item));
      addNotice("Cuenta de chofer actualizada", `Se guardaron los cambios de ${input.name}.`);
    },
    removeDriver: (driverId) => {
      setDrivers((current) => current.filter((driver) => driver.id !== driverId));
      void sendTransitUpdate(`/api/admin/drivers/${encodeURIComponent(driverId)}`, "DELETE");
    },
    toggleDriver: (driverId) => {
      const driver = drivers.find((item) => item.id === driverId);
      if (!driver) return;
      const active = !driver.active;
      setDrivers((current) => current.map((item) => item.id === driverId ? { ...item, active } : item));
      void sendTransitUpdate(`/api/admin/drivers/${encodeURIComponent(driverId)}`, "PATCH", { active });
    },
  }), [authReady, authUser, units, drivers, favoriteRoutes, alerts, notices, trip, enabledRoutes, selectedRouteNumber, gpsSharing, serverConnected]);

  return <TransitContext.Provider value={value}>{children}</TransitContext.Provider>;
}

export function useTransit() {
  const context = useContext(TransitContext);
  if (!context) throw new Error("useTransit debe usarse dentro de TransitProvider");
  return context;
}
