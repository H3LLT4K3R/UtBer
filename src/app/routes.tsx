import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppScaffold, C, TopBar } from "@/components/utber-ui";
import { getNearbyBusStops, getNearbyMappedRoutes, getTrafficReports, searchMapPlaces } from "@/services/api";
import type { MapPlace, MappedTransitRoute, MapStop, TrafficReport } from "@/services/api";

const ACCENT = C.lime;
const CARD = C.card;
const LINE = C.line;
const TEXT = C.ink;
const MUTED = C.muted;
const TECAMACHALCO = { latitude: 18.8667, longitude: -97.7167 };
type Filter = "Todo" | "Lugares" | "Paradas";

export default function RoutesScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 980;
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>("Todo");
  const [places, setPlaces] = React.useState<MapPlace[]>([]);
  const [stops, setStops] = React.useState<MapStop[]>([]);
  const [stopsSource, setStopsSource] = React.useState("");
  const [trafficReports, setTrafficReports] = React.useState<TrafficReport[]>([]);
  const [mappedRoutes, setMappedRoutes] = React.useState<MappedTransitRoute[]>([]);
  const [matchedRoutes, setMatchedRoutes] = React.useState<MappedTransitRoute[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [stopsBusy, setStopsBusy] = React.useState(true);
  const [routesBusy, setRoutesBusy] = React.useState(true);
  const [routeLookupUnavailable, setRouteLookupUnavailable] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [stopsMessage, setStopsMessage] = React.useState("");
  const [center, setCenter] = React.useState(TECAMACHALCO);

  const loadStops = React.useCallback(async (point = TECAMACHALCO) => {
    setStopsBusy(true);
    setStopsMessage("");
    setStopsSource("");
    try {
      const result = await getNearbyBusStops(point, 1800);
      setStops(result.stops);
      setStopsSource(result.source);
      if (!result.stops.length) setStopsMessage("OpenStreetMap no tiene paradas de autobús registradas en esta zona todavía.");
    } catch {
      setStops([]);
      setStopsMessage("No pudimos cargar las paradas del mapa. Intenta actualizar en un momento.");
    } finally {
      setStopsBusy(false);
    }
  }, []);

  React.useEffect(() => { void loadStops(); }, [loadStops]);

  const loadMappedRoutes = React.useCallback(async (point = TECAMACHALCO) => {
    setRoutesBusy(true);
    try {
      const result = await getNearbyMappedRoutes(point, 15000);
      setMappedRoutes(result.routes);
      setRouteLookupUnavailable(false);
    } catch {
      setMappedRoutes([]);
      setRouteLookupUnavailable(true);
    } finally {
      setRoutesBusy(false);
    }
  }, []);

  React.useEffect(() => { void loadMappedRoutes(); }, [loadMappedRoutes]);

  React.useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const reports = await getTrafficReports(center, 2500);
        if (!cancelled) setTrafficReports(reports);
      } catch {
        if (!cancelled) setTrafficReports([]);
      }
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 30_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [center.latitude, center.longitude]);

  const search = async () => {
    const term = query.trim();
    if (term.length < 3) {
      setMessage("Escribe al menos 3 letras: por ejemplo, Gran Bodega, Aurrera, Pemex o una colonia.");
      setPlaces([]);
      return;
    }
    setBusy(true);
    setRoutesBusy(true);
    setMessage("");
    setPlaces([]);
    setMatchedRoutes([]);
    try {
      const [placeResult, routeResult] = await Promise.allSettled([searchMapPlaces(term, center), getNearbyMappedRoutes(center, 15000)]);
      setRouteLookupUnavailable(routeResult.status === "rejected");
      if (placeResult.status === "rejected" && routeResult.status === "rejected") throw placeResult.reason;
      const found = placeResult.status === "fulfilled" ? placeResult.value : [];
      const availableRoutes = routeResult.status === "fulfilled" ? routeResult.value.routes : [];
      setPlaces(found);
      const normalized = term.toLocaleLowerCase("es-MX");
      const matchingRoutes = availableRoutes.filter((route) => `${route.ref} ${route.name} ${route.operator} ${route.network}`.toLocaleLowerCase("es-MX").includes(normalized.replace(/^(ruta|línea)\s+/i, "")));
      setMappedRoutes(availableRoutes);
      setMatchedRoutes(matchingRoutes);
      if (!found.length && !matchingRoutes.length) setMessage(routeResult.status === "rejected"
        ? "No pudimos consultar las líneas mapeadas ahora. Prueba nuevamente en un momento."
        : "No encontramos ese lugar ni una línea de transporte etiquetada en OpenStreetMap cerca de Tecamachalco.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo consultar el mapa.");
    } finally {
      setBusy(false);
      setRoutesBusy(false);
    }
  };

  const openMap = (point: { latitude: number; longitude: number }, name: string) => {
    router.push({
      pathname: "/map",
      params: { destinationLat: String(point.latitude), destinationLon: String(point.longitude), destinationName: name },
    });
  };

  const selectPlace = (place: MapPlace) => {
    const title = place.name.split(",").slice(0, 2).join(",");
    setCenter({ latitude: place.latitude, longitude: place.longitude });
    void loadStops({ latitude: place.latitude, longitude: place.longitude });
    void loadMappedRoutes({ latitude: place.latitude, longitude: place.longitude });
    openMap({ latitude: place.latitude, longitude: place.longitude }, title);
  };

  const showPlaces = filter !== "Paradas";
  const showStops = filter !== "Lugares";

  return (
    <AppScaffold activeTab="routes" variant="dark">
      <TopBar section="rutas y combis" variant="dark" />
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>TECAMACHALCO · PUEBLA</Text>
        <Text style={styles.title}>Encuentra tu camino</Text>
        <Text style={styles.subtitle}>Busca lugares reales y paradas registradas en el mapa.</Text>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={19} color="#AEB9CC" />
        <TextInput
          value={query}
          onChangeText={(value) => { setQuery(value); setPlaces([]); setMatchedRoutes([]); setMessage(""); }}
          onSubmitEditing={() => { void search(); }}
          returnKeyType="search"
          placeholder="Colonia, Gran Bodega, Aurrera, Pemex…"
          placeholderTextColor="#7F8BA3"
          style={styles.searchInput}
          accessibilityLabel="Buscar colonia o lugar real"
        />
        {query ? <Pressable onPress={() => { setQuery(""); setPlaces([]); setMatchedRoutes([]); setMessage(""); }} accessibilityLabel="Limpiar búsqueda"><Ionicons name="close-circle" size={18} color={MUTED} /></Pressable> : null}
        <Pressable onPress={() => { void search(); }} disabled={busy} style={styles.searchButton} accessibilityLabel="Buscar lugares">
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
        </Pressable>
      </View>
      {message ? <Text style={styles.message}>{message}</Text> : null}

      <View style={styles.filters}>
        {(["Todo", "Lugares", "Paradas"] as Filter[]).map((item) => {
          const active = filter === item;
          return <Pressable key={item} onPress={() => setFilter(item)} style={[styles.filterChip, active && styles.filterChipActive]}><Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text></Pressable>;
        })}
        <View style={{ flex: 1 }} />
        <View style={styles.osmBadge}><View style={styles.badgeDot} /><Text style={styles.osmText}>MAPA REAL</Text></View>
      </View>

      {showPlaces ? <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>{places.length ? "Resultados de búsqueda" : "Lugares cercanos"}</Text><Text style={styles.sectionCaption}>{places.length ? "Coincidencias encontradas en OpenStreetMap" : "Busca una colonia, tienda o gasolinera"}</Text></View>
          <Ionicons name="location" size={19} color={ACCENT} />
        </View>
        {places.length ? <View style={styles.listCard}>
          {places.map((place, index) => {
            const name = place.name.split(",").slice(0, 2).join(",");
            return <Pressable key={place.id} onPress={() => selectPlace(place)} style={[styles.placeRow, index < places.length - 1 && styles.rowDivider]}>
              <View style={styles.placeIcon}><Ionicons name={place.type.includes("fuel") ? "flash" : "business"} size={17} color="#D9D3FF" /></View>
              <View style={styles.rowCopy}><Text numberOfLines={1} style={styles.rowTitle}>{name}</Text><Text numberOfLines={1} style={styles.rowMeta}>{place.type.replaceAll("_", " ")} · OpenStreetMap</Text></View>
              <Ionicons name="chevron-forward" size={17} color="#75839E" />
            </Pressable>;
          })}
        </View> : <View style={styles.emptyPlaces}><View style={styles.emptyIcon}><Ionicons name="search" size={18} color={ACCENT} /></View><Text style={styles.emptyTitle}>Busca un destino real</Text><Text style={styles.emptyText}>Prueba “Gran Bodega”, “Bodega Aurrera”, “Pemex” o el nombre de tu colonia.</Text></View>}
      </View> : null}

      {filter !== "Paradas" && (matchedRoutes.length > 0 || (!query.trim() && mappedRoutes.length > 0) || routesBusy) ? <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>{matchedRoutes.length ? "Líneas que coinciden" : "Líneas mapeadas"}</Text><Text style={styles.sectionCaption}>{routeLookupUnavailable ? "OpenStreetMap no respondió para consultar líneas" : "Relaciones de transporte publicadas en OpenStreetMap"}</Text></View>
          {routesBusy ? <ActivityIndicator size="small" color={ACCENT} /> : <Ionicons name="git-branch" size={18} color={C.mint} />}
        </View>
        {(matchedRoutes.length ? matchedRoutes : mappedRoutes).map((route, index, list) => <Pressable key={route.id} onPress={() => { void Linking.openURL(route.osmUrl); }} style={[styles.routeResult, index < list.length - 1 && styles.rowDivider]}>
          <View style={styles.routeIcon}><Ionicons name="bus" size={17} color={C.mint} /></View>
          <View style={styles.rowCopy}><Text numberOfLines={1} style={styles.rowTitle}>{route.ref ? `Ruta ${route.ref} · ` : ""}{route.name}</Text><Text numberOfLines={1} style={styles.rowMeta}>{route.operator || route.network || "Operador sin etiquetar"} · OSM #{route.id.replace("osm-relation-", "")}</Text></View>
          <Ionicons name="open-outline" size={15} color="#75839E" />
        </Pressable>)}
      </View> : null}

      {showStops ? <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>Paradas y terminales</Text><Text style={styles.sectionCaption}>{stopsSource.includes("parcial") ? "Búsqueda parcial en OpenStreetMap; puede faltar cobertura" : "Puntos etiquetados en OpenStreetMap · zona de Tecamachalco"}</Text></View>
          <Pressable onPress={() => { void loadStops(center); }} style={styles.refreshButton} accessibilityLabel="Actualizar paradas">
            {stopsBusy ? <ActivityIndicator size="small" color="#D9D3FF" /> : <Ionicons name="refresh" size={17} color="#D9D3FF" />}
          </Pressable>
        </View>
        {stops.length ? <View style={styles.listCard}>
          {stops.slice(0, 12).map((stop, index) => {
            const report = nearestTraffic(stop, trafficReports);
            const nearbyReport = report && distanceBetween(stop, report) <= 250 ? report : null;
            return <Pressable key={stop.id} onPress={() => openMap({ latitude: stop.latitude, longitude: stop.longitude }, stop.name)} style={[styles.stopRow, index < Math.min(stops.length, 12) - 1 && styles.rowDivider]}>
              <View style={styles.stopIcon}><Ionicons name={stop.kind === "Terminal" ? "bus" : "bus-outline"} size={17} color="#4DDBB4" /></View>
              <View style={styles.rowCopy}><Text numberOfLines={1} style={styles.rowTitle}>{stop.name}</Text><Text numberOfLines={1} style={styles.rowMeta}>{stop.kind}{stop.network ? ` · ${stop.network}` : ""}{stop.shelter ? " · Techada" : ""}{stop.bench ? " · Asiento" : ""}</Text><Text style={[styles.trafficMeta, nearbyReport ? { color: nearbyReport.level === "congestionado" ? "#FF8A8D" : nearbyReport.level === "lento" ? "#F4BD78" : C.mint } : null]}>{nearbyReport ? `Tráfico ${nearbyReport.level} · ${timeAgo(nearbyReport.reportedAt)}` : "Sin reporte de tráfico reciente"}</Text></View>
              <Ionicons name="chevron-forward" size={17} color="#75839E" />
            </Pressable>;
          })}
        </View> : <View style={styles.emptyStops}>
          {stopsBusy ? <ActivityIndicator color={ACCENT} /> : <Ionicons name="bus-outline" size={21} color={MUTED} />}
          <Text style={styles.emptyStopsText}>{stopsBusy ? "Buscando paradas cercanas…" : stopsMessage || "No se encontraron paradas registradas cerca."}</Text>
        </View>}
      </View> : null}

      <View style={[styles.infoCard, wide && styles.infoCardWide]}>
        <View style={styles.infoIcon}><Ionicons name="information-circle" size={19} color="#D9D3FF" /></View>
        <View style={styles.infoCopy}><Text style={styles.infoTitle}>Rutas oficiales</Text><Text style={styles.infoText}>Las líneas y frecuencias de combis aparecerán cuando se publiquen datos verificables de los operadores. Las unidades que compartan GPS sí se muestran en el mapa en tiempo real.</Text></View>
      </View>
    </AppScaffold>
  );
}

function distanceBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const factor = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(factor), Math.sqrt(1 - factor));
}

function nearestTraffic(point: { latitude: number; longitude: number }, reports: TrafficReport[]) {
  return [...reports].sort((a, b) => distanceBetween(point, a) - distanceBetween(point, b))[0] ?? null;
}

function timeAgo(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60_000));
  if (minutes < 1) return "ahora";
  return `${minutes} min`;
}

const styles = StyleSheet.create({
  heading: { marginTop: 3, marginBottom: 18 },
  eyebrow: { color: C.mint, fontSize: 9, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: TEXT, fontSize: 27, lineHeight: 33, fontWeight: "900", letterSpacing: -0.6, marginTop: 7 },
  subtitle: { color: MUTED, fontSize: 11, lineHeight: 16, marginTop: 5 },
  searchBox: { minHeight: 53, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 14, paddingRight: 7, backgroundColor: CARD, borderWidth: 1, borderColor: LINE, borderRadius: 16 },
  searchInput: { flex: 1, color: TEXT, fontSize: 12, paddingVertical: 10 },
  searchButton: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: ACCENT },
  message: { color: "#F4BD78", fontSize: 10, lineHeight: 15, marginTop: 8, paddingHorizontal: 3 },
  filters: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 15 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: CARD, borderWidth: 1, borderColor: LINE },
  filterChipActive: { backgroundColor: ACCENT, borderColor: ACCENT },
  filterText: { color: "#A5B0C5", fontSize: 10, fontWeight: "800" },
  filterTextActive: { color: "#FFFFFF" },
  osmBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  badgeDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: "#4DDBB4" },
  osmText: { color: C.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  section: { marginTop: 23 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 11 },
  sectionTitle: { color: TEXT, fontSize: 15, fontWeight: "900" },
  sectionCaption: { color: MUTED, fontSize: 9, marginTop: 4 },
  refreshButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  listCard: { backgroundColor: CARD, borderRadius: 18, borderColor: LINE, borderWidth: 1, paddingHorizontal: 12 },
  placeRow: { minHeight: 65, flexDirection: "row", alignItems: "center", gap: 10 },
  stopRow: { minHeight: 59, flexDirection: "row", alignItems: "center", gap: 10 },
  routeResult: { minHeight: 63, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  rowDivider: { borderBottomColor: LINE, borderBottomWidth: 1 },
  placeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#2A2250", alignItems: "center", justifyContent: "center" },
  stopIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#123B50", alignItems: "center", justifyContent: "center" },
  routeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#123B50", alignItems: "center", justifyContent: "center" },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { color: TEXT, fontSize: 11, fontWeight: "800" },
  rowMeta: { color: MUTED, fontSize: 9, marginTop: 4, textTransform: "capitalize" },
  trafficMeta: { color: "#76839B", fontSize: 8, marginTop: 4, textTransform: "capitalize" },
  emptyPlaces: { alignItems: "center", paddingVertical: 23, paddingHorizontal: 20, borderRadius: 18, backgroundColor: CARD, borderColor: LINE, borderWidth: 1 },
  emptyIcon: { width: 35, height: 35, borderRadius: 12, backgroundColor: "#2A2250", alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: TEXT, fontSize: 12, fontWeight: "800", marginTop: 9 },
  emptyText: { color: MUTED, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 5, maxWidth: 310 },
  emptyStops: { minHeight: 66, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 15, borderRadius: 17, backgroundColor: CARD, borderWidth: 1, borderColor: LINE },
  emptyStopsText: { flex: 1, color: MUTED, fontSize: 10, lineHeight: 15 },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, marginTop: 22, backgroundColor: "#171D32", borderWidth: 1, borderColor: "#302849", borderRadius: 17 },
  infoCardWide: { maxWidth: 770 },
  infoIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: "#2A2250", alignItems: "center", justifyContent: "center" },
  infoCopy: { flex: 1 },
  infoTitle: { color: TEXT, fontSize: 11, fontWeight: "900" },
  infoText: { color: MUTED, fontSize: 9, lineHeight: 14, marginTop: 5 },
});
