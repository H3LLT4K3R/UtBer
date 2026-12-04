import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppScaffold, C, Card, LabelPill, RouteMark, SectionHeading, TopBar } from "@/components/utber-ui";
import { getNearbyMappedRoutes, searchMapPlaces } from "@/services/api";
import type { MappedTransitRoute, MapPlace } from "@/services/api";
import { routes, useTransit } from "@/services/transit-context";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const { units, favoriteRoutes, selectedRouteNumber, setSelectedRouteNumber, trip, gpsSharing, serverConnected } = useTransit();
  const [query, setQuery] = React.useState("");
  const [places, setPlaces] = React.useState<MapPlace[]>([]);
  const [routeMatches, setRouteMatches] = React.useState<MappedTransitRoute[]>([]);
  const [searchBusy, setSearchBusy] = React.useState(false);
  const [searchMessage, setSearchMessage] = React.useState("");
  const selected = routes.find((route) => route.number === selectedRouteNumber) ?? routes[2];
  const selectedUnits = units.filter((unit) => {
    const updatedAt = unit.updatedAt ? Date.parse(unit.updatedAt) : Number.NaN;
    return unit.routeNumber === selected.number && unit.active && unit.live && Number.isFinite(updatedAt) && Date.now() - updatedAt <= 30_000;
  });
  const liveUnits = units.filter((unit) => {
    const updatedAt = unit.updatedAt ? Date.parse(unit.updatedAt) : Number.NaN;
    return Boolean(unit.live && Number.isFinite(updatedAt) && Date.now() - updatedAt <= 30_000 && Number.isFinite(unit.latitude) && Number.isFinite(unit.longitude));
  });
  const eta = selectedUnits.length ? Math.min(...selectedUnits.map((unit) => unit.eta)) : null;
  const favorites = favoriteRoutes.map((number) => routes.find((route) => route.number === number)).filter((route) => route !== undefined);
  let liveStatus = liveUnits.length ? "UNIDADES EN VIVO" : "ESPERANDO GPS";
  let heroSubtitle = liveUnits.length
    ? `${liveUnits.length} unidad${liveUnits.length === 1 ? "" : "es"} comparte${liveUnits.length === 1 ? "" : "n"} su ubicación.`
    : "Las unidades aparecerán cuando un conductor active su GPS.";
  if (trip) {
    liveStatus = !gpsSharing ? "RECORRIDO DE MUESTRA" : serverConnected ? "GPS EN VIVO" : "GPS DE ESTE CELULAR";
    heroSubtitle = `Unidad ${trip.unitLabel} · Ruta ${trip.routeNumber}`;
  }

  const openMap = (number = selected.number) => {
    setSelectedRouteNumber(number);
    router.push("/map");
  };

  const searchPlaces = async () => {
    const term = query.trim();
    const normalize = (value: string) => value.toLocaleLowerCase("es-MX").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const normalized = normalize(term).replace(/^(ruta|linea)(?:\s+de\s+prueba)?\s+/i, "").trim();
    const localRoutes = routes.filter((route) => {
      const number = normalize(route.number);
      const description = normalize(`${route.name} ${route.detail} ${route.stops.join(" ")}`);
      return normalized.length > 0 && (number === normalized || number.startsWith(normalized) || description.includes(normalized));
    });
    if (term.length < 3 && !localRoutes.length) {
      setSearchMessage("Escribe una colonia, tienda, gasolinera o punto de referencia.");
      setPlaces([]);
      return;
    }
    setSearchBusy(true);
    setSearchMessage("");
    try {
      if (localRoutes.length) {
        setPlaces([]);
        setRouteMatches(localRoutes.map((route) => ({
          id: `utber-${route.number}`,
          name: route.name,
          ref: route.number,
          operator: "Ruta de prueba · UtBer",
          network: route.detail,
          mode: "bus",
          osmUrl: "",
        })));
        return;
      }

      const [placeResult, routeResult] = await Promise.allSettled([
        searchMapPlaces(term, { latitude: 18.8667, longitude: -97.7167 }),
        getNearbyMappedRoutes({ latitude: 18.8667, longitude: -97.7167 }),
      ]);
      if (placeResult.status === "rejected" && routeResult.status === "rejected") throw placeResult.reason;
      const found = placeResult.status === "fulfilled" ? placeResult.value : [];
      const nearbyRoutes = routeResult.status === "fulfilled" ? routeResult.value.routes : [];
      const matches = nearbyRoutes.filter((route) => normalize(`${route.ref} ${route.name} ${route.operator} ${route.network}`).includes(normalized));
      setPlaces(found);
      setRouteMatches(matches);
      if (!found.length && !matches.length) setSearchMessage(routeResult.status === "rejected"
        ? "No pudimos consultar las líneas mapeadas ahora. Prueba nuevamente en un momento."
        : "No encontramos ese lugar ni una línea de transporte mapeada en Tecamachalco.");
    } catch (error) {
      setSearchMessage(error instanceof Error ? error.message : "No se pudo consultar el mapa.");
    } finally {
      setSearchBusy(false);
    }
  };

  const openPlace = (place: MapPlace) => {
    const name = place.name.split(",").slice(0, 2).join(",");
    setQuery("");
    setPlaces([]);
    setRouteMatches([]);
    router.push({ pathname: "/map", params: { destinationLat: String(place.latitude), destinationLon: String(place.longitude), destinationName: name } });
  };

  return (
    <AppScaffold activeTab="home">
      <TopBar section="CIUDAD" />
      <View style={[styles.greetingRow, wide && styles.greetingRowWide]}>
        <View style={styles.greetingCopy}>
          <Text style={styles.greetingEyebrow}>EN SERVICIO · TECAMACHALCO</Text>
          <Text style={[styles.greeting, wide && styles.greetingWide]}>Hola, viajero.</Text>
          <Text style={styles.greetingSub}>Busca un destino o revisa las unidades que comparten GPS.</Text>
        </View>
      </View>

      <View style={[styles.columns, wide && styles.columnsWide]}>
        <View style={styles.primaryColumn}>
          <View style={styles.searchCard}>
            <Ionicons name="search" size={19} color={C.mintDark} />
            <TextInput value={query} onChangeText={(value) => { setQuery(value); setPlaces([]); setRouteMatches([]); setSearchMessage(""); }} onSubmitEditing={() => { void searchPlaces(); }} placeholder="Busca una colonia, tienda o destino" placeholderTextColor={C.muted} style={styles.searchInput} returnKeyType="search" />
            {query ? <Pressable onPress={() => { setQuery(""); setPlaces([]); setRouteMatches([]); setSearchMessage(""); }}><Ionicons name="close-circle" size={18} color={C.muted} /></Pressable> : null}
            <Pressable onPress={() => { void searchPlaces(); }} style={styles.searchKeyboard} accessibilityLabel="Buscar lugar real">
              {searchBusy ? <ActivityIndicator size="small" color={C.ink} /> : <Ionicons name="arrow-forward" size={16} color={C.ink} />}
            </Pressable>
          </View>
          {places.length || routeMatches.length ? (
            <View style={styles.searchResults}>
              {places.map((place) => (
                <Pressable key={place.id} onPress={() => openPlace(place)} style={styles.searchResult}>
                  <View style={styles.searchResultIcon}><Ionicons name="location" size={16} color={C.mintDark} /></View>
                  <View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.searchResultTitle}>{place.name.split(",").slice(0, 2).join(",")}</Text><Text style={styles.searchResultSub}>{place.type.replaceAll("_", " ")} · OpenStreetMap</Text></View>
                  <Ionicons name="chevron-forward" size={17} color={C.muted} />
                </Pressable>
              ))}
              {routeMatches.map((route) => (
                <Pressable key={route.id} onPress={() => { if (route.osmUrl) void Linking.openURL(route.osmUrl); else openMap(route.ref); }} style={styles.searchResult}>
                  <RouteMark number={route.ref || "BUS"} color={C.mintDark} size={34} />
                  <View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.searchResultTitle}>{route.ref ? `Ruta ${route.ref} · ` : ""}{route.name}</Text><Text style={styles.searchResultSub}>{route.operator || route.network || "Línea mapeada en OpenStreetMap"}</Text></View>
                  <Ionicons name={route.osmUrl ? "open-outline" : "arrow-forward"} size={16} color={C.muted} />
                </Pressable>
              ))}
            </View>
          ) : null}
          {searchMessage ? <Text style={styles.noResults}>{searchMessage}</Text> : null}

          <Pressable onPress={() => openMap()} style={({ pressed }) => [styles.hero, pressed && styles.pressed]}>
            <View style={styles.heroTop}>
              <View style={styles.liveLabel}><View style={styles.liveDot} /><Text style={styles.liveText}>{liveStatus}</Text></View>
              <Ionicons name="arrow-forward" size={19} color={C.lime} />
            </View>
            <Text style={[styles.heroTitle, wide && styles.heroTitleWide]}>{trip ? "Todo listo para tu recorrido." : "Tu siguiente combi, sin adivinar."}</Text>
            <Text style={styles.heroSub}>{heroSubtitle}</Text>
            <View style={styles.heroBottom}>
              <View style={styles.heroRoute}>
                <RouteMark number={selected.number} color={selected.color} size={39} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroRouteTitle}>Ruta {selected.number}</Text>
                  <Text style={styles.heroRouteSub}>Línea aún pendiente de validar con el operador</Text>
                </View>
              </View>
              <View style={styles.heroEta}>
                <Text style={styles.heroEtaValue}>{eta === null ? "—" : `${eta}`}<Text style={styles.heroEtaUnit}>{eta === null ? "" : " min"}</Text></Text>
                <Text style={styles.heroEtaLabel}>{eta === null ? "SIN UNIDADES" : "LLEGA EN"}</Text>
              </View>
            </View>
            <View style={styles.heroCta}><Text style={styles.heroCtaText}>Ver recorrido en el mapa</Text><Ionicons name="arrow-forward" size={15} color={C.lime} /></View>
          </Pressable>

          <SectionHeading title="Líneas de muestra" action="Ver mapa" onAction={() => router.push("/map")} />
          <View style={styles.routeList}>
            {routes.map((route) => {
              const routeUnits = units.filter((unit) => {
                const updatedAt = unit.updatedAt ? Date.parse(unit.updatedAt) : Number.NaN;
                return unit.routeNumber === route.number && unit.active && unit.live && Number.isFinite(updatedAt) && Date.now() - updatedAt <= 30_000;
              });
              const nextEta = routeUnits.length ? Math.min(...routeUnits.map((unit) => unit.eta)) : null;
              return (
                <Pressable key={route.number} onPress={() => openMap(route.number)} style={({ pressed }) => [styles.routeRow, pressed && styles.pressed]}>
                  <RouteMark number={route.number} color={route.color} />
                  <View style={styles.routeRowInfo}>
                    <Text style={styles.routeRowName}>Ruta {route.number} <Text style={styles.routeRowDirection}>· {route.name}</Text></Text>
                    <Text style={styles.routeRowStops} numberOfLines={1}>{route.detail}</Text>
                  </View>
                  <View style={styles.etaTag}><Text style={styles.etaValue}>{nextEta === null ? "—" : `${nextEta}′`}</Text><Text style={styles.etaCaption}>{nextEta === null ? "SIN SEÑAL" : "PRÓXIMA"}</Text></View>
                  <Ionicons name="chevron-forward" size={16} color={C.muted} />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.secondaryColumn, wide && styles.secondaryWide]}>
          <SectionHeading title="Tu rutina" />
          {favorites.length ? favorites.map((route) => (
            <Pressable key={route.number} onPress={() => openMap(route.number)} style={styles.favoriteCard}>
              <View style={styles.favoriteTop}><View style={styles.favoriteIcon}><Ionicons name="heart" size={15} color={C.mintDark} /></View><Text style={styles.favoriteCaption}>TRAYECTO FAVORITO</Text><Ionicons name="arrow-forward" size={17} color={C.muted} /></View>
              <Text style={styles.favoriteTitle}>{route.stops[0]} <Text style={styles.arrowText}>→</Text> {route.stops[route.stops.length - 1]}</Text>
              <Text style={styles.favoriteSub}>Ruta {route.number} · {route.frequency} · ${route.fare}.00</Text>
              <View style={styles.favoriteFoot}><Text style={styles.favoriteLink}>Planear salida</Text><Ionicons name="arrow-forward" size={14} color={C.mintDark} /></View>
            </Pressable>
          )) : (
            <Card style={styles.emptyFavorite}><View style={styles.emptyIcon}><Ionicons name="heart-outline" size={19} color={C.mintDark} /></View><Text style={styles.emptyTitle}>Guarda tu trayecto</Text><Text style={styles.emptyText}>Marca una ruta como favorita para tenerla lista cada día.</Text><Pressable onPress={() => router.push("/routes")}><Text style={styles.inlineLink}>Explorar rutas  →</Text></Pressable></Card>
          )}

          <View style={styles.tipCard}>
            <View style={styles.tipHead}><View style={styles.tipIcon}><Ionicons name="sparkles" size={17} color="#FFFFFF" /></View><Text style={styles.tipEyebrow}>UTBER PULSO</Text><View style={styles.demoPill}><Text style={styles.demoText}>BETA</Text></View></View>
            <Text style={styles.tipTitle}>Viajes con más contexto.</Text>
            <Text style={styles.tipBody}>La ocupación se actualiza con reportes de quienes van a bordo. Ayúdanos a que el siguiente viaje llegue mejor preparado.</Text>
            <Pressable onPress={() => router.push("/map")} style={styles.tipAction}><Text style={styles.tipActionText}>Ver unidades</Text><Ionicons name="arrow-forward" size={14} color={C.lime} /></Pressable>
          </View>

        </View>
      </View>
      <Text style={styles.footerNote}>La búsqueda usa lugares reales del mapa. Las líneas de combi y sus frecuencias siguen pendientes de validación con los operadores; una unidad solo aparece en vivo cuando comparte GPS.</Text>
    </AppScaffold>
  );
}

const styles = StyleSheet.create({
  greetingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 19 },
  greetingRowWide: { marginBottom: 28 },
  greetingCopy: { flex: 1, paddingRight: 12 },
  greetingEyebrow: { color: C.mintDark, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  greeting: { color: C.ink, fontSize: 26, fontWeight: "900", letterSpacing: -0.9, marginTop: 5 },
  greetingWide: { fontSize: 34, letterSpacing: -1.1 },
  greetingSub: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  sunBadge: { width: 45, height: 45, backgroundColor: C.lime, borderRadius: 17, justifyContent: "center", alignItems: "center" },
  columns: { gap: 21 },
  columnsWide: { flexDirection: "row", alignItems: "flex-start", gap: 30 },
  primaryColumn: { flex: 1.2 },
  secondaryColumn: { flex: 0.8 },
  secondaryWide: { paddingTop: 0 },
  hero: { borderRadius: 25, backgroundColor: "#10182A", borderColor: "#382054", borderWidth: 1, padding: 22, overflow: "hidden" },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  liveLabel: { flexDirection: "row", alignItems: "center", gap: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.mint },
  liveText: { color: "#B7CBC8", fontSize: 9, letterSpacing: 1, fontWeight: "800" },
  heroTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "900", letterSpacing: -0.7, lineHeight: 29, marginTop: 18, maxWidth: 360 },
  heroTitleWide: { fontSize: 29, lineHeight: 35, maxWidth: 520 },
  heroSub: { color: "#B8CCCD", fontSize: 12, marginTop: 6 },
  heroBottom: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 21, paddingVertical: 12, paddingHorizontal: 11, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 17 },
  heroRoute: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  heroRouteTitle: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  heroRouteSub: { color: "#B8CCCD", fontSize: 10, marginTop: 4 },
  heroEta: { alignItems: "flex-end", minWidth: 61 },
  heroEtaValue: { color: C.lime, fontSize: 21, fontWeight: "900" },
  heroEtaUnit: { fontSize: 11 },
  heroEtaLabel: { color: "#AABDBD", fontSize: 8, fontWeight: "800", letterSpacing: 0.7, marginTop: 2 },
  heroCta: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 7, marginTop: 15 },
  heroCtaText: { color: C.lime, fontSize: 12, fontWeight: "800" },
  searchCard: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 15, marginTop: 15, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 17 },
  searchInput: { flex: 1, color: C.ink, fontSize: 13, paddingVertical: 10 },
  searchKeyboard: { width: 31, height: 31, borderRadius: 11, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  searchResults: { marginTop: 6, backgroundColor: C.card, borderRadius: 16, borderColor: C.line, borderWidth: 1, overflow: "hidden" },
  searchResult: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: C.line },
  searchResultIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  searchResultTitle: { color: C.ink, fontSize: 12, fontWeight: "800" },
  searchResultSub: { color: C.muted, fontSize: 10, marginTop: 3 },
  noResults: { color: C.muted, padding: 14, fontSize: 12 },
  routeList: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 21, paddingHorizontal: 13 },
  routeRow: { minHeight: 74, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  routeRowInfo: { flex: 1, minWidth: 0 },
  routeRowName: { color: C.ink, fontSize: 12, fontWeight: "800" },
  routeRowDirection: { color: C.muted, fontWeight: "600" },
  routeRowStops: { color: C.muted, fontSize: 10, marginTop: 5 },
  etaTag: { alignItems: "flex-end", minWidth: 47 },
  etaValue: { color: C.ink, fontSize: 14, fontWeight: "900" },
  etaCaption: { color: C.muted, fontSize: 7, fontWeight: "800", letterSpacing: 0.5, marginTop: 2 },
  pressed: { opacity: 0.83 },
  favoriteCard: { backgroundColor: C.mintSoft, borderRadius: 21, padding: 16, marginBottom: 10 },
  favoriteTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  favoriteIcon: { width: 28, height: 28, borderRadius: 10, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  favoriteCaption: { flex: 1, color: C.mintDark, fontSize: 8, fontWeight: "900", letterSpacing: 0.9 },
  favoriteTitle: { color: C.ink, fontSize: 15, fontWeight: "900", marginTop: 15 },
  arrowText: { color: C.mintDark },
  favoriteSub: { color: C.muted, fontSize: 10, marginTop: 5 },
  favoriteFoot: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 7, marginTop: 14 },
  favoriteLink: { color: C.mintDark, fontSize: 11, fontWeight: "900" },
  emptyFavorite: { marginBottom: 10 },
  emptyIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: C.ink, fontSize: 13, fontWeight: "800", marginTop: 10 },
  emptyText: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  inlineLink: { color: C.mintDark, fontSize: 11, fontWeight: "800", marginTop: 12 },
  tipCard: { borderRadius: 21, backgroundColor: C.navy, padding: 17, marginTop: 8 },
  tipHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  tipIcon: { width: 29, height: 29, borderRadius: 10, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
  tipEyebrow: { color: C.lime, fontSize: 9, fontWeight: "900", letterSpacing: 1, flex: 1 },
  demoPill: { backgroundColor: "rgba(255,255,255,0.13)", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  demoText: { color: "#D3DEDB", fontSize: 7, fontWeight: "900" },
  tipTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "900", marginTop: 14 },
  tipBody: { color: "#B8CCCD", fontSize: 11, lineHeight: 16, marginTop: 6 },
  tipAction: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 7, marginTop: 14 },
  tipActionText: { color: C.lime, fontSize: 11, fontWeight: "800" },
  driverLink: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 13, marginTop: 12 },
  driverIcon: { width: 36, height: 36, borderRadius: 13, backgroundColor: C.lime, justifyContent: "center", alignItems: "center" },
  driverTitle: { color: C.ink, fontSize: 11, fontWeight: "800" },
  driverSub: { color: C.muted, fontSize: 9, marginTop: 3 },
  footerNote: { color: C.muted, fontSize: 9, lineHeight: 14, marginTop: 17, textAlign: "center" },
});
