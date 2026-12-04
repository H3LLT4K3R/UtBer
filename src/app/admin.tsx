import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AppScaffold, C, Card, LabelPill, PageHeading, RouteMark, SectionHeading, TopBar } from "@/components/utber-ui";
import { routes, useTransit } from "@/services/transit-context";

export default function AdminScreen() {
  const { units, drivers, enabledRoutes, toggleRoute, addUnit, removeUnit, toggleUnit, addDriver, removeDriver, toggleDriver } = useTransit();
  const [driverName, setDriverName] = React.useState("");
  const [driverRoute, setDriverRoute] = React.useState("100");
  const activeUnits = units.filter((unit) => unit.active).length;
  const activeDrivers = drivers.filter((driver) => driver.active).length;

  const createDriver = () => {
    const name = driverName.trim();
    if (!name) return;
    addDriver(name, driverRoute);
    setDriverName("");
  };

  return (
    <AppScaffold activeTab="more">
      <TopBar section="administración" back />
      <View style={styles.adminBanner}><View style={styles.adminIcon}><Ionicons name="settings" size={21} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.adminEyebrow}>PANEL DE CONTROL</Text><Text style={styles.adminTitle}>La red, bajo control.</Text></View><LabelPill color={C.mintDark} soft={C.mintSoft}>LOCAL</LabelPill></View>
      <PageHeading eyebrow="Administración demo" title="Panel UtBer" description="Organiza rutas, unidades y conductores para probar los flujos beta." />

      <View style={styles.statsRow}>
        <Stat icon="git-branch" value={`${enabledRoutes.length}`} label="RUTAS ACTIVAS" color={C.mint} />
        <Stat icon="bus" value={`${activeUnits}`} label="UNIDADES" color={C.lime} />
        <Stat icon="people" value={`${activeDrivers}`} label="CONDUCTORES" color={C.mintSoft} />
      </View>

      <SectionHeading title="Rutas" action="Ver mapa" onAction={() => router.push("/map")} />
      <View style={styles.listCard}>
        {routes.map((route) => {
          const enabled = enabledRoutes.includes(route.number);
          const routeUnits = units.filter((unit) => unit.routeNumber === route.number);
          return <View key={route.number} style={styles.routeRow}><RouteMark number={route.number} color={route.color} size={39} /><View style={styles.routeCopy}><Text style={styles.routeName}>Ruta {route.number} · {route.name}</Text><Text style={styles.routeMeta}>{route.stops.length} paradas clave · {routeUnits.length} unidades registradas</Text></View><Pressable onPress={() => toggleRoute(route.number)} style={[styles.toggle, enabled && styles.toggleOn]}><View style={[styles.toggleKnob, enabled && styles.toggleKnobOn]} /></Pressable></View>;
        })}
      </View>

      <SectionHeading title="Flota" action="Agregar unidad" onAction={() => addUnit(driverRoute)} />
      <View style={styles.listCard}>
        <View style={styles.filterLine}><Text style={styles.filterLabel}>AGREGAR A</Text>{routes.map((route) => <Pressable key={route.number} onPress={() => setDriverRoute(route.number)} style={[styles.routeChip, driverRoute === route.number && { backgroundColor: route.color, borderColor: route.color }]}><Text style={[styles.routeChipText, driverRoute === route.number && styles.routeChipActiveText]}>{route.number}</Text></Pressable>)}</View>
        {units.length ? units.map((unit) => {
          const route = routes.find((item) => item.number === unit.routeNumber)!;
          return <View key={unit.id} style={styles.unitRow}><View style={[styles.unitIcon, { backgroundColor: `${route.color}1A` }]}><Ionicons name="bus" size={16} color={route.color} /></View><View style={styles.routeCopy}><Text style={styles.unitName}>{unit.label} · Ruta {unit.routeNumber}</Text><Text style={styles.routeMeta}>{unit.occupancy} ocupación · muestra</Text></View><Pressable onPress={() => toggleUnit(unit.id)} style={[styles.statusButton, unit.active && styles.statusButtonOn]}><Text style={[styles.statusText, unit.active && styles.statusTextOn]}>{unit.active ? "Activa" : "Pausada"}</Text></Pressable><Pressable onPress={() => removeUnit(unit.id)} style={styles.deleteButton} accessibilityLabel={`Eliminar ${unit.label}`}><Ionicons name="trash-outline" size={15} color={C.danger} /></Pressable></View>;
        }) : <Text style={styles.emptyMessage}>No hay unidades registradas.</Text>}
      </View>

      <SectionHeading title="Conductores" />
      <Card style={styles.driverCreate}>
        <Text style={styles.formLabel}>AGREGAR AL DIRECTORIO LOCAL</Text>
        <TextInput value={driverName} onChangeText={setDriverName} placeholder="Nombre del conductor" placeholderTextColor={C.muted} style={styles.nameInput} returnKeyType="done" onSubmitEditing={createDriver} />
        <View style={styles.assignRow}><Text style={styles.formLabel}>RUTA</Text>{routes.map((route) => <Pressable key={route.number} onPress={() => setDriverRoute(route.number)} style={[styles.assignChip, driverRoute === route.number && styles.assignChipActive]}><Text style={[styles.assignText, driverRoute === route.number && styles.assignTextActive]}>{route.number}</Text></Pressable>)}</View>
        <Pressable onPress={createDriver} style={[styles.addDriverButton, !driverName.trim() && styles.addDisabled]}><Ionicons name="person-add" size={15} color="#FFFFFF" /><Text style={styles.addDriverText}>Agregar conductor</Text></Pressable>
      </Card>
      <View style={styles.listCard}>
        {drivers.length ? drivers.map((driver) => <View key={driver.id} style={styles.driverRow}><View style={styles.driverAvatar}><Ionicons name="person" size={15} color={C.mintDark} /></View><View style={styles.routeCopy}><Text style={styles.driverName}>{driver.name}</Text><Text style={styles.routeMeta}>Ruta {driver.routeNumber} · {driver.active ? "disponible" : "fuera de turno"}</Text></View><Pressable onPress={() => toggleDriver(driver.id)} style={[styles.statusButton, driver.active && styles.statusButtonOn]}><Text style={[styles.statusText, driver.active && styles.statusTextOn]}>{driver.active ? "Activo" : "Pausado"}</Text></Pressable><Pressable onPress={() => removeDriver(driver.id)} style={styles.deleteButton} accessibilityLabel={`Eliminar ${driver.name}`}><Ionicons name="trash-outline" size={15} color={C.danger} /></Pressable></View>) : <Text style={styles.emptyMessage}>Agrega el primer conductor al directorio.</Text>}
      </View>

      <View style={styles.demoNotice}><Ionicons name="information-circle" size={17} color={C.mintDark} /><Text style={styles.demoNoticeText}>Los cambios de este panel se guardan en la sesión actual del dispositivo. Conectar una base de datos y cuentas de operador será parte de una siguiente etapa.</Text></View>
    </AppScaffold>
  );
}

function Stat({ icon, value, label, color }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string; color: string }) {
  return <Card style={styles.statCard}><View style={[styles.statIcon, { backgroundColor: color }]}><Ionicons name={icon} size={17} color="#FFFFFF" /></View><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></Card>;
}

const styles = StyleSheet.create({
  adminBanner: { minHeight: 65, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, backgroundColor: C.navy, paddingHorizontal: 14, marginBottom: 22 },
  adminIcon: { height: 39, width: 39, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: C.lime },
  adminEyebrow: { color: "#A9BFBD", fontSize: 8, letterSpacing: 1, fontWeight: "900" },
  adminTitle: { color: "#FFFFFF", fontSize: 13, fontWeight: "900", marginTop: 4 },
  statsRow: { flexDirection: "row", gap: 8 },
  statCard: { flex: 1, padding: 11, borderRadius: 17 },
  statIcon: { width: 31, height: 31, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  statValue: { color: C.ink, fontSize: 18, fontWeight: "900", marginTop: 9 },
  statLabel: { color: C.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.3, marginTop: 2 },
  listCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 19, paddingHorizontal: 12 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 62, borderBottomWidth: 1, borderColor: C.line },
  routeCopy: { flex: 1, minWidth: 0 },
  routeName: { color: C.ink, fontSize: 10, fontWeight: "800" },
  routeMeta: { color: C.muted, fontSize: 8, marginTop: 4 },
  toggle: { width: 36, height: 21, borderRadius: 12, padding: 3, backgroundColor: "#37445A", justifyContent: "center" },
  toggleOn: { backgroundColor: C.mint },
  toggleKnob: { width: 15, height: 15, borderRadius: 8, backgroundColor: "#FFFFFF" },
  toggleKnobOn: { alignSelf: "flex-end" },
  filterLine: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 7, borderBottomWidth: 1, borderColor: C.line },
  filterLabel: { color: C.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.7, marginRight: 3 },
  routeChip: { minWidth: 34, height: 25, paddingHorizontal: 8, borderRadius: 9, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  routeChipText: { color: C.muted, fontSize: 8, fontWeight: "900" },
  routeChipActiveText: { color: "#FFFFFF" },
  unitRow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderColor: C.line },
  unitIcon: { width: 31, height: 31, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  unitName: { color: C.ink, fontSize: 10, fontWeight: "800" },
  statusButton: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 9, backgroundColor: C.canvas },
  statusButtonOn: { backgroundColor: C.mintSoft },
  statusText: { color: C.muted, fontSize: 8, fontWeight: "800" },
  statusTextOn: { color: C.mintDark },
  deleteButton: { width: 28, height: 30, alignItems: "center", justifyContent: "center" },
  driverCreate: { borderRadius: 18, padding: 13, marginBottom: 9 },
  formLabel: { color: C.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.8 },
  nameInput: { height: 41, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, color: C.ink, fontSize: 11, marginTop: 7 },
  assignRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  assignChip: { width: 32, height: 26, borderRadius: 9, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  assignChipActive: { backgroundColor: C.navy },
  assignText: { color: C.muted, fontSize: 8, fontWeight: "900" },
  assignTextActive: { color: C.lime },
  addDriverButton: { height: 39, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, backgroundColor: C.lime, marginTop: 11 },
  addDisabled: { opacity: 0.5 },
  addDriverText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 53, borderBottomWidth: 1, borderColor: C.line },
  driverAvatar: { width: 31, height: 31, borderRadius: 11, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  driverName: { color: C.ink, fontSize: 10, fontWeight: "800" },
  emptyMessage: { color: C.muted, fontSize: 10, paddingVertical: 13 },
  demoNotice: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, backgroundColor: C.mintSoft, borderRadius: 14, marginTop: 15 },
  demoNoticeText: { flex: 1, color: C.ink, fontSize: 9, lineHeight: 14 },
});
