import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppScaffold, C, Card, LabelPill, PageHeading, RouteMark, TopBar } from "@/components/utber-ui";
import { routes, useTransit } from "@/services/transit-context";

export default function DriverScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const { units, trip, gpsSharing, serverConnected, selectedRouteNumber, startTrip, finishTrip, setSelectedRouteNumber, signOut } = useTransit();
  const [routeNumber, setRouteNumber] = React.useState(trip?.routeNumber ?? selectedRouteNumber);
  const [unitId, setUnitId] = React.useState<string | null>(null);
  const [customUnitMode, setCustomUnitMode] = React.useState(false);
  const [customUnitLabel, setCustomUnitLabel] = React.useState("");
  const [starting, setStarting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [elapsed, setElapsed] = React.useState(0);
  const active = Boolean(trip);
  const route = routes.find((item) => item.number === (trip?.routeNumber ?? routeNumber)) ?? routes[0];
  const routeUnits = units.filter((unit) => unit.routeNumber === route.number && unit.active);
  const selectedUnit = routeUnits.find((unit) => unit.id === unitId) ?? routeUnits[0] ?? null;
  const stopIndex = trip ? Math.min(Math.floor(elapsed / 600), route.stops.length - 1) : 0;
  const nextStop = route.stops[Math.min(stopIndex + 1, route.stops.length - 1)];

  React.useEffect(() => {
    if (!trip) { setElapsed(0); return; }
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - trip.startedAt) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [trip?.startedAt]);

  const start = async () => {
    if (customUnitMode && !customUnitLabel.trim()) {
      setMessage("Escribe el número o la placa de tu unidad para continuar.");
      return;
    }
    setStarting(true);
    setMessage("");
    let point: { latitude: number; longitude: number } | undefined;
    let canShareGps = false;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status === "granted") {
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        canShareGps = true;
      } else {
        setMessage("El recorrido puede iniciar, pero el GPS no se compartirá. Activa el permiso de ubicación para que las personas te vean en el mapa.");
      }
    } catch {
      setMessage("No pudimos leer el GPS. Inicia en modo de muestra o revisa los permisos de ubicación.");
    }
    const unitLabel = customUnitMode && customUnitLabel.trim() ? customUnitLabel.trim() : selectedUnit?.label ?? `${route.number}-01`;
    startTrip(route.number, unitLabel, point, canShareGps);
    setSelectedRouteNumber(route.number);
    setStarting(false);
  };

  const finish = () => {
    finishTrip();
    setMessage("Recorrido finalizado. Dejaste de compartir tu ubicación.");
  };

  const formatTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <AppScaffold activeTab="more">
      <TopBar section="modo conductor" />
      <View style={styles.driverBanner}>
        <View style={styles.driverAvatar}><Ionicons name="car-sport" size={23} color="#FFFFFF" /></View>
        <View style={{ flex: 1 }}><Text style={styles.bannerEyebrow}>HOLA, CONDUCTOR</Text><Text style={styles.bannerTitle}>Tu turno, más sencillo.</Text></View>
        <LabelPill color={active ? "#FFFFFF" : "#F5EEEE"} soft={active ? C.mint : "rgba(255,255,255,0.16)"}>{active ? "EN RUTA" : "EN PAUSA"}</LabelPill>
      </View>

      <PageHeading eyebrow="Herramientas para conducir" title={active ? "Recorrido activo" : "Inicia tu recorrido"} description="Comparte tu ubicación con pasajeros mientras sigues tu ruta." />

      {active ? (
        <Card style={styles.activeTripCard}>
          <View style={styles.activeTop}><View style={styles.gpsSignal}><View style={[styles.signalDot, gpsSharing && styles.signalDotOn]} /><Text style={styles.signalText}>{gpsSharing ? serverConnected ? "GPS EN RED" : "GPS LOCAL · SIN SERVIDOR" : "MODO DE MUESTRA"}</Text></View><Text style={styles.timer}>{formatTime(elapsed)}</Text></View>
          <View style={styles.activeRouteRow}><RouteMark number={route.number} color={route.color} size={46} /><View style={{ flex: 1 }}><Text style={styles.activeRouteName}>{route.name}</Text><Text style={styles.activeUnit}>{trip?.unitLabel} · {route.stops.length} paradas clave</Text></View><Ionicons name="radio" size={19} color={gpsSharing ? C.mintDark : C.amber} /></View>
          <View style={styles.liveNotice}><Ionicons name="information-circle" size={16} color={C.mintDark} /><Text style={styles.liveNoticeText}>{gpsSharing && serverConnected ? "Tu ubicación se comparte con pasajeros conectados al servidor." : gpsSharing ? "El GPS está activo en este teléfono. Enciende el servidor UtBer para compartirlo con pasajeros." : "Este recorrido no comparte coordenadas. Finaliza y vuelve a iniciar con el permiso GPS habilitado."}</Text></View>
          <Pressable onPress={finish} style={styles.stopButton}><Ionicons name="stop-circle-outline" size={19} color="#FFFFFF" /><Text style={styles.stopButtonText}>Finalizar recorrido</Text></Pressable>
        </Card>
      ) : (
        <Card style={styles.setupCard}>
          <View style={styles.setupIntro}><View style={styles.setupIcon}><Ionicons name="navigate" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.setupTitle}>Tu ruta de hoy</Text><Text style={styles.setupSub}>Elige ruta y unidad antes de salir.</Text></View><Text style={styles.setupStep}>1 / 2</Text></View>
          <Text style={styles.fieldLabel}>RUTA</Text>
          <View style={styles.routeChoices}>{routes.map((item) => <Pressable key={item.number} onPress={() => { setRouteNumber(item.number); setUnitId(null); }} style={[styles.routeChoice, routeNumber === item.number && { borderColor: C.mintDark, backgroundColor: C.mintSoft }]}><RouteMark number={item.number} color={item.color} size={34} /><Text style={styles.routeChoiceName}>{item.name}</Text>{routeNumber === item.number ? <Ionicons name="checkmark-circle" size={18} color={C.mintDark} /> : null}</Pressable>)}</View>

          <View style={styles.vehicleHeading}><Text style={styles.fieldLabel}>UNIDAD</Text><Text style={styles.vehicleOptional}>Se puede cambiar luego</Text></View>
          <View style={styles.vehicleChoices}>{routeUnits.map((unit) => <Pressable key={unit.id} onPress={() => { setUnitId(unit.id); setCustomUnitMode(false); }} style={[styles.vehicleChoice, !customUnitMode && selectedUnit?.id === unit.id && styles.vehicleChoiceActive]}><Ionicons name="bus" size={16} color={!customUnitMode && selectedUnit?.id === unit.id ? C.mintDark : C.muted} /><Text style={[styles.vehicleLabel, !customUnitMode && selectedUnit?.id === unit.id && styles.vehicleLabelActive]}>{unit.label}</Text></Pressable>)}<Pressable onPress={() => { setCustomUnitMode(true); setUnitId(null); }} style={[styles.vehicleChoice, customUnitMode && styles.vehicleChoiceActive]}><Ionicons name="add-circle-outline" size={16} color={customUnitMode ? C.mintDark : C.muted} /><Text style={[styles.vehicleLabel, customUnitMode && styles.vehicleLabelActive]}>Otra</Text></Pressable></View>
          {customUnitMode ? (
            <TextInput
              value={customUnitLabel}
              onChangeText={setCustomUnitLabel}
              placeholder="Escribe el número o placa de tu unidad (ej. U-18)"
              placeholderTextColor={C.muted}
              style={styles.customUnitInput}
              maxLength={14}
              autoCapitalize="characters"
              accessibilityLabel="Número o placa de la unidad"
            />
          ) : null}

          <View style={styles.checklist}><View style={styles.checkRow}><Ionicons name="checkmark-circle" size={16} color={C.mintDark} /><Text style={styles.checkText}>Sin distracciones: comparte GPS automáticamente</Text></View><View style={styles.checkRow}><Ionicons name="checkmark-circle" size={16} color={C.mintDark} /><Text style={styles.checkText}>Los pasajeros ven ruta, próxima parada y llegada</Text></View></View>
          <Pressable onPress={start} disabled={starting || (customUnitMode && !customUnitLabel.trim())} style={({ pressed }) => [styles.startButton, (starting || (customUnitMode && !customUnitLabel.trim())) && styles.startDisabled, pressed && styles.pressed]}>{starting ? <ActivityIndicator color="#FFFFFF" /> : <><Ionicons name="play" size={16} color="#FFFFFF" /><Text style={styles.startButtonText}>Iniciar recorrido</Text></>}</Pressable>
          <Text style={styles.gpsHint}>Al iniciar, solicita permiso GPS. La app no transmite datos cuando el recorrido está detenido.</Text>
        </Card>
      )}

      {message ? <View style={styles.inlineMessage}><Ionicons name="information-circle-outline" size={17} color={C.mintDark} /><Text style={styles.inlineMessageText}>{message}</Text></View> : null}

      <View style={[styles.columns, wide && styles.columnsWide]}>
        <View style={styles.routeSection}>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Siguiente parada</Text><Text style={styles.todayLabel}>RUTA ACTIVA</Text></View>
          <Card style={styles.stopsCard}>
            <View style={styles.stopTop}><View style={styles.stopTrack}><View style={styles.stopDotDone} /><View style={styles.stopConnector} /><View style={[styles.stopDotCurrent, active && styles.stopDotCurrentActive]} /><View style={styles.stopConnector} /><View style={styles.stopDot} /></View><View style={styles.stopLabels}><Text style={styles.stopPassed}>{route.stops[stopIndex]}</Text><Text style={styles.stopCurrent}>{nextStop}</Text><Text style={styles.stopFuture}>{route.stops[route.stops.length - 1]}</Text></View></View>
            {active ? <View style={styles.nextStopCallout}><Ionicons name="navigate-circle" size={18} color={C.mintDark} /><Text style={styles.nextStopCalloutText}>Próxima: <Text style={styles.nextStopStrong}>{nextStop}</Text></Text><Text style={styles.minutes}>Siguiente</Text></View> : <Text style={styles.pretripHint}>El recorrido se actualizará cuando inicies.</Text>}
          </Card>
        </View>

        <View style={styles.statsSection}>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Tu resumen</Text><Text style={styles.todayLabel}>HOY</Text></View>
          <View style={styles.statsGrid}><Card style={styles.statCard}><View style={styles.statIcon}><Ionicons name="time-outline" size={17} color={C.mintDark} /></View><Text style={styles.statValue}>{active ? formatTime(elapsed) : "—"}</Text><Text style={styles.statLabel}>EN RECORRIDO</Text></Card><Card style={styles.statCard}><View style={styles.statIcon}><Ionicons name="navigate-outline" size={17} color={C.mintDark} /></View><Text style={styles.statValue}>{trip?.latitude ? "GPS" : "—"}</Text><Text style={styles.statLabel}>SEÑAL</Text></Card></View>
        </View>
      </View>

      <View style={styles.safety}><View style={styles.safetyIcon}><Ionicons name="shield-checkmark" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.safetyTitle}>Primero la seguridad</Text><Text style={styles.safetyBody}>Configura tu unidad antes de manejar. UtBer no requiere que toques el teléfono durante el recorrido.</Text></View></View>
      <Pressable onPress={() => { signOut(); router.replace("/login"); }} style={styles.logout}><Ionicons name="log-out-outline" size={17} color={C.mintDark} /><Text style={styles.logoutText}>Cerrar sesión</Text></Pressable>
    </AppScaffold>
  );
}

const styles = StyleSheet.create({
  driverBanner: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: 11, borderRadius: 19, backgroundColor: C.navy, paddingHorizontal: 14, marginBottom: 22 },
  driverAvatar: { width: 39, height: 39, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
  bannerEyebrow: { color: "#A6BFBC", fontSize: 8, letterSpacing: 1, fontWeight: "900" },
  bannerTitle: { color: "#FFFFFF", fontSize: 13, fontWeight: "800", marginTop: 4 },
  activeTripCard: { padding: 16, borderRadius: 22 },
  activeTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  gpsSignal: { flexDirection: "row", alignItems: "center", gap: 6 },
  signalDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.amber },
  signalDotOn: { backgroundColor: C.mint },
  signalText: { color: C.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.7 },
  timer: { color: C.ink, fontSize: 15, fontWeight: "900", fontVariant: ["tabular-nums"] },
  activeRouteRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 },
  activeRouteName: { color: C.ink, fontSize: 13, fontWeight: "900" },
  activeUnit: { color: C.muted, fontSize: 10, marginTop: 4 },
  liveNotice: { flexDirection: "row", gap: 8, padding: 11, borderRadius: 13, backgroundColor: C.mintSoft, marginTop: 14 },
  liveNoticeText: { flex: 1, color: C.ink, fontSize: 9, lineHeight: 14 },
  stopButton: { height: 47, borderRadius: 15, backgroundColor: C.navy, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 13 },
  stopButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  setupCard: { padding: 16, borderRadius: 22 },
  setupIntro: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 14 },
  setupIcon: { width: 35, height: 35, borderRadius: 12, backgroundColor: C.lime, justifyContent: "center", alignItems: "center" },
  setupTitle: { color: C.ink, fontSize: 13, fontWeight: "900" },
  setupSub: { color: C.muted, fontSize: 9, marginTop: 3 },
  setupStep: { color: C.muted, fontSize: 9, fontWeight: "900" },
  fieldLabel: { color: C.muted, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  routeChoices: { gap: 7, marginTop: 8 },
  routeChoice: { minHeight: 47, flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 9 },
  routeChoiceName: { color: C.ink, fontSize: 10, fontWeight: "800", flex: 1 },
  vehicleHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16 },
  vehicleOptional: { color: C.muted, fontSize: 8 },
  vehicleChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 },
  vehicleChoice: { minWidth: 76, height: 35, borderRadius: 11, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 9, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 },
  vehicleChoiceActive: { backgroundColor: C.mintSoft, borderColor: C.mintDark },
  vehicleLabel: { color: C.muted, fontSize: 9, fontWeight: "800" },
  vehicleLabelActive: { color: C.mintDark },
  checklist: { gap: 8, marginTop: 15, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  checkRow: { flexDirection: "row", gap: 7, alignItems: "center" },
  checkText: { color: C.muted, fontSize: 9 },
  startButton: { minHeight: 48, borderRadius: 15, backgroundColor: C.lime, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 13 },
  startDisabled: { opacity: 0.5 },
  startButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  gpsHint: { color: C.muted, fontSize: 8, lineHeight: 12, textAlign: "center", marginTop: 9 },
  pressed: { opacity: 0.8 },
  inlineMessage: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderRadius: 13, backgroundColor: C.mintSoft, padding: 11, marginTop: 11 },
  inlineMessageText: { flex: 1, color: C.ink, fontSize: 10, lineHeight: 15 },
  columns: { gap: 13, marginTop: 21 },
  columnsWide: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  routeSection: { flex: 1.1 },
  statsSection: { flex: 0.9 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  sectionTitle: { color: C.ink, fontSize: 15, fontWeight: "900" },
  mapLink: { color: C.mintDark, fontSize: 10, fontWeight: "800" },
  todayLabel: { color: C.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  stopsCard: { borderRadius: 19, padding: 14 },
  stopTop: { flexDirection: "row", gap: 10 },
  stopTrack: { width: 13, alignItems: "center", paddingVertical: 3 },
  stopDotDone: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.mint },
  stopDotCurrent: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.muted, backgroundColor: C.card },
  stopDotCurrentActive: { backgroundColor: C.lime, borderColor: C.mintDark },
  stopDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#627087" },
  stopConnector: { width: 2, minHeight: 22, backgroundColor: C.line },
  stopLabels: { flex: 1, justifyContent: "space-between", minHeight: 82 },
  stopPassed: { color: C.muted, fontSize: 9, textDecorationLine: "line-through" },
  stopCurrent: { color: C.ink, fontSize: 11, fontWeight: "900" },
  stopFuture: { color: C.muted, fontSize: 9 },
  nextStopCallout: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.mintSoft, borderRadius: 12, paddingHorizontal: 10, marginTop: 12 },
  nextStopCalloutText: { flex: 1, color: C.ink, fontSize: 9 },
  nextStopStrong: { fontWeight: "900" },
  minutes: { color: C.mintDark, fontSize: 8, fontWeight: "900" },
  pretripHint: { color: C.muted, fontSize: 9, marginTop: 12 },
  statsGrid: { flexDirection: "row", gap: 8 },
  statCard: { flex: 1, padding: 12, borderRadius: 17 },
  statIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  statValue: { color: C.ink, fontSize: 16, fontWeight: "900", marginTop: 11 },
  statLabel: { color: C.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.5, marginTop: 3 },
  safety: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, backgroundColor: C.mintSoft, borderWidth: 1, borderColor: C.line, borderRadius: 12, marginTop: 16 },
  safetyIcon: { height: 36, width: 36, borderRadius: 10, backgroundColor: C.mintDark, alignItems: "center", justifyContent: "center" },
  safetyTitle: { color: C.ink, fontSize: 13, fontWeight: "800" },
  safetyBody: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  logout: { minHeight: 45, marginTop: 18, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  logoutText: { color: C.coral, fontSize: 11, fontWeight: "800" },
});
