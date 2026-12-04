import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppScaffold, C, Card, LabelPill, PageHeading, RouteMark, SectionHeading, TopBar } from "@/components/utber-ui";
import { routes, useTransit } from "@/services/transit-context";

export default function AdminScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const { units, drivers, enabledRoutes, toggleRoute, addUnit, removeUnit, toggleUnit, updateUnit, createDriverAccount, updateDriverAccount, removeDriver, toggleDriver } = useTransit();
  const [driverName, setDriverName] = React.useState("");
  const [driverEmail, setDriverEmail] = React.useState("");
  const [driverPassword, setDriverPassword] = React.useState("");
  const [driverRoute, setDriverRoute] = React.useState("100");
  const [unitRoute, setUnitRoute] = React.useState("100");
  const [editingUnitId, setEditingUnitId] = React.useState<string | null>(null);
  const [unitLabel, setUnitLabel] = React.useState("");
  const [unitOccupancy, setUnitOccupancy] = React.useState<"Baja" | "Media" | "Alta">("Media");
  const [savingUnit, setSavingUnit] = React.useState(false);
  const [unitMessage, setUnitMessage] = React.useState("");
  const [formMessage, setFormMessage] = React.useState("");
  const [creatingAccount, setCreatingAccount] = React.useState(false);
  const [editingDriverId, setEditingDriverId] = React.useState<string | null>(null);
  const activeUnits = units.filter((unit) => unit.active).length;
  const activeDrivers = drivers.filter((driver) => driver.active).length;

  const createDriver = async () => {
    const name = driverName.trim();
    const email = driverEmail.trim().toLowerCase();
    const securePassword = driverPassword.length >= 8 && /[a-z]/.test(driverPassword) && /[A-Z]/.test(driverPassword) && /\d/.test(driverPassword) && /[^A-Za-z0-9]/.test(driverPassword);
    if (name.length < 3 || !email.includes("@") || (!editingDriverId && !securePassword)) {
      setFormMessage(editingDriverId ? "Escribe un nombre y correo válidos." : "Revisa el nombre y el correo. La contraseña debe incluir mayúscula, minúscula, número y símbolo.");
      return;
    }
    setCreatingAccount(true);
    setFormMessage("");
    try {
      if (editingDriverId) await updateDriverAccount(editingDriverId, { name, email, routeNumber: driverRoute });
      else await createDriverAccount({ name, email, password: driverPassword, routeNumber: driverRoute });
      setDriverName(""); setDriverEmail(""); setDriverPassword(""); setEditingDriverId(null);
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : "No se pudo crear la cuenta.");
    } finally { setCreatingAccount(false); }
  };

  const editDriver = (driver: (typeof drivers)[number]) => {
    setEditingDriverId(driver.id);
    setDriverName(driver.name);
    setDriverEmail(driver.email || "");
    setDriverRoute(driver.routeNumber);
    setDriverPassword("");
    setFormMessage("");
  };

  const cancelEdit = () => {
    setEditingDriverId(null); setDriverName(""); setDriverEmail(""); setDriverPassword(""); setFormMessage("");
  };

  const editUnit = (unit: (typeof units)[number]) => {
    setEditingUnitId(unit.id); setUnitLabel(unit.label); setUnitRoute(unit.routeNumber); setUnitOccupancy(unit.occupancy); setUnitMessage("");
  };
  const saveUnit = async () => {
    if (!editingUnitId || !unitLabel.trim()) return;
    setSavingUnit(true);
    try {
      await updateUnit(editingUnitId, { label: unitLabel.trim(), routeNumber: unitRoute, occupancy: unitOccupancy });
      setEditingUnitId(null);
    } catch (error) { setUnitMessage(error instanceof Error ? error.message : "No se pudo guardar la unidad."); }
    finally { setSavingUnit(false); }
  };

  return (
    <AppScaffold activeTab="more">
      <TopBar section="administración" back />
      <View style={styles.adminBanner}><View style={styles.adminIcon}><Ionicons name="settings-outline" size={21} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.adminEyebrow}>OPERACIÓN</Text><Text style={styles.adminTitle}>Administración de la red</Text><Text style={styles.adminSubtitle}>Rutas, unidades y conductores en un solo lugar.</Text></View>{wide ? <LabelPill color={C.mintDark} soft={C.mintSoft}>PANEL LOCAL</LabelPill> : null}</View>
      <PageHeading eyebrow="RESUMEN" title="Operación de transporte" description="Administra las rutas y el personal de la red." />

      <View style={[styles.statsRow, wide && styles.statsRowWide]}>
        <Stat icon="git-branch" value={`${enabledRoutes.length}`} label="Rutas" color={C.mintDark} compact={!wide} />
        <Stat icon="bus" value={`${activeUnits}`} label="Unidades" color={C.mint} compact={!wide} />
        <Stat icon="people" value={`${activeDrivers}`} label="Conductores" color={C.amber} compact={!wide} />
      </View>

      <SectionHeading title="Rutas" action="Ver mapa" onAction={() => router.push("/map")} />
      <View style={styles.listCard}>
        {routes.map((route) => {
          const enabled = enabledRoutes.includes(route.number);
          const routeUnits = units.filter((unit) => unit.routeNumber === route.number);
          return <View key={route.number} style={styles.routeRow}><RouteMark number={route.number} color={route.color} size={42} /><View style={styles.routeCopy}><Text style={styles.routeName}>Ruta {route.number} · {route.name}</Text><Text style={styles.routeMeta}>{route.stops.length} paradas · {routeUnits.length} unidades</Text></View><Pressable onPress={() => toggleRoute(route.number)} accessibilityRole="switch" accessibilityState={{ checked: enabled }} accessibilityLabel={`Activar ruta ${route.number}`} style={[styles.toggle, enabled && styles.toggleOn]}><View style={[styles.toggleKnob, enabled && styles.toggleKnobOn]} /></Pressable><Text style={[styles.routeState, enabled && styles.routeStateOn]}>{enabled ? "Activa" : "Pausada"}</Text></View>;
        })}
      </View>

      <SectionHeading title="Flota" action="Agregar unidad" onAction={() => addUnit(unitRoute)} />
      <View style={styles.listCard}>
        <View style={styles.filterLine}><Text style={styles.filterLabel}>NUEVA UNIDAD PARA</Text>{routes.map((route) => <Pressable key={route.number} onPress={() => setUnitRoute(route.number)} accessibilityRole="radio" accessibilityState={{ selected: unitRoute === route.number }} style={[styles.routeChip, unitRoute === route.number && styles.routeChipActive]}><Text style={[styles.routeChipText, unitRoute === route.number && styles.routeChipActiveText]}>{route.number}</Text></Pressable>)}</View>
        {editingUnitId ? <View style={styles.unitEditor}><Text style={styles.formLabel}>EDITAR UNIDAD</Text><TextInput value={unitLabel} onChangeText={setUnitLabel} style={styles.nameInput} placeholder="Número de unidad" placeholderTextColor={C.muted} accessibilityLabel="Número de unidad" /><Text style={styles.unitEditorLabel}>Ruta</Text><View style={styles.assignRow}>{routes.map((route) => <Pressable key={route.number} onPress={() => setUnitRoute(route.number)} style={[styles.assignChip, unitRoute === route.number && styles.assignChipActive]}><Text style={[styles.assignText, unitRoute === route.number && styles.assignTextActive]}>{route.number}</Text></Pressable>)}</View><Text style={styles.unitEditorLabel}>Ocupación</Text><View style={styles.assignRow}>{(["Baja", "Media", "Alta"] as const).map((level) => <Pressable key={level} onPress={() => setUnitOccupancy(level)} style={[styles.assignChip, unitOccupancy === level && styles.assignChipActive]}><Text style={[styles.assignText, unitOccupancy === level && styles.assignTextActive]}>{level}</Text></Pressable>)}</View>{unitMessage ? <Text accessibilityRole="alert" style={styles.formMessage}>{unitMessage}</Text> : null}<View style={styles.unitEditorActions}><Pressable onPress={() => setEditingUnitId(null)} style={styles.cancelUnit}><Text style={styles.cancelEditText}>Cancelar</Text></Pressable><Pressable onPress={() => { void saveUnit(); }} disabled={savingUnit || !unitLabel.trim()} style={[styles.saveUnitButton, (!unitLabel.trim() || savingUnit) && styles.addDisabled]}><Text style={styles.saveUnitText}>{savingUnit ? "Guardando…" : "Guardar cambios"}</Text></Pressable></View></View> : null}
        {units.length ? units.map((unit) => {
          const route = routes.find((item) => item.number === unit.routeNumber) ?? routes[0];
          return <View key={unit.id} style={styles.unitRow}><View style={[styles.unitIcon, { backgroundColor: `${route.color}1A` }]}><Ionicons name="bus" size={17} color={route.color} /></View><View style={styles.routeCopy}><Text style={styles.unitName}>{unit.label} · Ruta {unit.routeNumber}</Text><Text style={styles.routeMeta}>{unit.occupancy} ocupación · unidad de muestra</Text></View><Pressable onPress={() => editUnit(unit)} style={styles.editButton} accessibilityRole="button" accessibilityLabel={`Editar unidad ${unit.label}`}><Ionicons name="create-outline" size={18} color={C.mintDark} /><Text style={styles.editButtonText}>Editar</Text></Pressable><Pressable onPress={() => toggleUnit(unit.id)} accessibilityRole="switch" accessibilityState={{ checked: unit.active }} accessibilityLabel={`Estado de ${unit.label}`} style={[styles.statusButton, unit.active && styles.statusButtonOn]}><Text style={[styles.statusText, unit.active && styles.statusTextOn]}>{unit.active ? "Activa" : "Pausada"}</Text></Pressable><Pressable onPress={() => removeUnit(unit.id)} style={styles.deleteButton} accessibilityRole="button" accessibilityLabel={`Eliminar ${unit.label}`}><Ionicons name="trash-outline" size={17} color={C.danger} /></Pressable></View>;
        }) : <Text style={styles.emptyMessage}>No hay unidades registradas.</Text>}
      </View>

      <SectionHeading title="Cuentas de choferes" />
      <Card style={styles.driverCreate}>
        <Text style={styles.formLabel}>{editingDriverId ? "EDITAR CUENTA DE CHOFER" : "CREAR ACCESO PARA UN NUEVO CHOFER"}</Text>
        <Text style={styles.formHint}>{editingDriverId ? "Actualiza sus datos de acceso o asígnale otra ruta." : "La cuenta podrá iniciar sesión en modo conductor. La contraseña debe incluir mayúscula, minúscula, número y símbolo."}</Text>
        <TextInput value={driverName} onChangeText={(value) => { setDriverName(value); setFormMessage(""); }} placeholder="Nombre completo" placeholderTextColor={C.muted} style={styles.nameInput} autoCapitalize="words" accessibilityLabel="Nombre del chofer" />
        <TextInput value={driverEmail} onChangeText={(value) => { setDriverEmail(value); setFormMessage(""); }} placeholder="Correo de acceso" placeholderTextColor={C.muted} style={styles.nameInput} autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="Correo de acceso del chofer" />
        {!editingDriverId ? <TextInput value={driverPassword} onChangeText={(value) => { setDriverPassword(value); setFormMessage(""); }} placeholder="Contraseña inicial segura" placeholderTextColor={C.muted} style={styles.nameInput} secureTextEntry autoComplete="new-password" accessibilityLabel="Contraseña inicial" /> : null}
        {formMessage ? <Text accessibilityRole="alert" style={styles.formMessage}>{formMessage}</Text> : null}
        <View style={styles.assignRow}><Text style={styles.formLabel}>RUTA</Text>{routes.map((route) => <Pressable key={route.number} onPress={() => setDriverRoute(route.number)} style={[styles.assignChip, driverRoute === route.number && styles.assignChipActive]}><Text style={[styles.assignText, driverRoute === route.number && styles.assignTextActive]}>{route.number}</Text></Pressable>)}</View>
        <Pressable onPress={() => { void createDriver(); }} disabled={creatingAccount} style={({ pressed }) => [styles.addDriverButton, creatingAccount && styles.addDisabled, pressed && styles.pressed]}><Ionicons name={editingDriverId ? "save-outline" : "person-add"} size={16} color="#FFFFFF" /><Text style={styles.addDriverText}>{creatingAccount ? "Guardando…" : editingDriverId ? "Guardar cambios" : "Crear cuenta de chofer"}</Text></Pressable>
        {editingDriverId ? <Pressable onPress={cancelEdit} style={styles.cancelEdit}><Text style={styles.cancelEditText}>Cancelar edición</Text></Pressable> : null}
      </Card>
      <View style={styles.rosterHeading}><Text style={styles.rosterTitle}>Choferes registrados</Text><Text style={styles.rosterCount}>{drivers.length}</Text></View>
      <View style={styles.listCard}>
        {drivers.length ? drivers.map((driver) => <View key={driver.id} style={styles.driverRow}><View style={styles.driverAvatar}><Ionicons name="person" size={17} color={C.mintDark} /></View><View style={styles.routeCopy}><Text style={styles.driverName}>{driver.name}</Text><Text style={styles.routeMeta}>{driver.email ? `${driver.email} · ` : ""}Ruta {driver.routeNumber} · {driver.active ? "disponible" : "fuera de turno"}</Text></View><Pressable onPress={() => editDriver(driver)} style={styles.editButton} accessibilityRole="button" accessibilityLabel={`Editar ${driver.name}`}><Ionicons name="create-outline" size={18} color={C.mintDark} /><Text style={styles.editButtonText}>Editar</Text></Pressable><Pressable onPress={() => toggleDriver(driver.id)} accessibilityRole="switch" accessibilityState={{ checked: driver.active }} accessibilityLabel={`Estado de ${driver.name}`} style={[styles.statusButton, driver.active && styles.statusButtonOn]}><Text style={[styles.statusText, driver.active && styles.statusTextOn]}>{driver.active ? "Activo" : "Pausado"}</Text></Pressable><Pressable onPress={() => removeDriver(driver.id)} style={styles.deleteButton} accessibilityRole="button" accessibilityLabel={`Eliminar ${driver.name}`}><Ionicons name="trash-outline" size={17} color={C.danger} /></Pressable></View>) : <Text style={styles.emptyMessage}>Agrega el primer conductor al directorio.</Text>}
      </View>

      <View style={styles.demoNotice}><Ionicons name="information-circle" size={17} color={C.mintDark} /><Text style={styles.demoNoticeText}>Las cuentas de chofer se crean en el servidor y quedan vinculadas a su ruta. Comparte la contraseña inicial con el chofer para que pueda iniciar sesión.</Text></View>
    </AppScaffold>
  );
}

function Stat({ icon, value, label, color, compact }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string; color: string; compact: boolean }) {
  return <Card style={[styles.statCard, compact && styles.statCardCompact]}><View style={[styles.statIcon, compact && styles.statIconCompact, { backgroundColor: `${color}14` }]}><Ionicons name={icon} size={18} color={color} /></View><View style={styles.statCopy}><Text style={styles.statValue}>{value}</Text><Text style={[styles.statLabel, compact && styles.statLabelCompact]}>{label}</Text></View></Card>;
}

const styles = StyleSheet.create({
  adminBanner: { minHeight: 78, flexDirection: "row", alignItems: "center", gap: 13, borderRadius: 14, backgroundColor: C.navy, paddingHorizontal: 18, paddingVertical: 12, marginBottom: 24 },
  adminIcon: { height: 42, width: 42, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: C.lime },
  adminEyebrow: { color: "#E9DADC", fontSize: 10, letterSpacing: 1, fontWeight: "800" },
  adminTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", marginTop: 3 },
  adminSubtitle: { color: "#E9DADC", fontSize: 12, marginTop: 3 },
  statsRow: { flexDirection: "row", gap: 10 },
  statsRowWide: { gap: 14 },
  statCard: { flex: 1, minHeight: 82, padding: 14, borderRadius: 13, flexDirection: "row", alignItems: "center", gap: 12 },
  statCardCompact: { minHeight: 100, padding: 11, alignItems: "flex-start", flexDirection: "column", gap: 7 },
  statIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  statIconCompact: { width: 30, height: 30, borderRadius: 9 },
  statCopy: { flex: 1 },
  statValue: { color: C.ink, fontSize: 22, fontWeight: "800" },
  statLabel: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 3 },
  statLabelCompact: { fontSize: 11, marginTop: 1 },
  listCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 16 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76, borderBottomWidth: 1, borderColor: C.line },
  routeCopy: { flex: 1, minWidth: 0 },
  routeName: { color: C.ink, fontSize: 14, fontWeight: "700" },
  routeMeta: { color: C.muted, fontSize: 11, marginTop: 4 },
  toggle: { width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: "#C8C0C1", justifyContent: "center" },
  toggleOn: { backgroundColor: C.mint },
  toggleKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#FFFFFF" },
  toggleKnobOn: { alignSelf: "flex-end" },
  routeState: { width: 54, color: C.muted, fontSize: 11 },
  routeStateOn: { color: C.mintDark, fontWeight: "700" },
  filterLine: { minHeight: 58, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 9, borderBottomWidth: 1, borderColor: C.line },
  unitEditor: { paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line },
  unitEditorLabel: { color: C.muted, fontSize: 12, fontWeight: "700", marginTop: 12 },
  unitEditorActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 12, marginTop: 14 },
  cancelUnit: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  saveUnitButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: 16, borderRadius: 9, backgroundColor: C.mintDark },
  saveUnitText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  filterLabel: { color: C.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.4, marginRight: 2 },
  routeChip: { minWidth: 42, minHeight: 34, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, borderColor: C.line, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  routeChipActive: { backgroundColor: C.mintDark, borderColor: C.mintDark },
  routeChipText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  routeChipActiveText: { color: "#FFFFFF" },
  unitRow: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderColor: C.line },
  unitIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  unitName: { color: C.ink, fontSize: 13, fontWeight: "700" },
  statusButton: { minHeight: 32, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: C.canvas },
  statusButtonOn: { backgroundColor: C.mintSoft },
  statusText: { color: C.muted, fontSize: 11, fontWeight: "700" },
  statusTextOn: { color: C.mintDark },
  deleteButton: { width: 28, height: 30, alignItems: "center", justifyContent: "center" },
  driverCreate: { borderRadius: 14, padding: 16, marginBottom: 10 },
  formLabel: { color: C.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  formHint: { color: C.muted, fontSize: 12, marginTop: 5, marginBottom: 5 },
  rosterHeading: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 8 },
  rosterTitle: { color: C.ink, fontSize: 14, fontWeight: "700" },
  rosterCount: { color: C.muted, fontSize: 12 },
  nameInput: { height: 46, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.canvas, paddingHorizontal: 12, color: C.ink, fontSize: 14, marginTop: 8 },
  assignRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 13 },
  assignChip: { minWidth: 38, height: 32, paddingHorizontal: 9, borderRadius: 9, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  assignChipActive: { backgroundColor: C.navy },
  assignText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  assignTextActive: { color: "#FFFFFF" },
  addDriverButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 10, backgroundColor: C.mintDark, marginTop: 14 },
  addDisabled: { opacity: 0.5 },
  addDriverText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  cancelEdit: { minHeight: 38, alignItems: "center", justifyContent: "center", marginTop: 4 },
  cancelEditText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, borderBottomWidth: 1, borderColor: C.line },
  driverAvatar: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  editButton: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, borderRadius: 8, backgroundColor: C.mintSoft },
  editButtonText: { color: C.mintDark, fontSize: 11, fontWeight: "700" },
  driverName: { color: C.ink, fontSize: 13, fontWeight: "700" },
  emptyMessage: { color: C.muted, fontSize: 13, paddingVertical: 13 },
  formMessage: { color: C.danger, fontSize: 12, marginTop: 7 },
  pressed: { opacity: 0.82 },
  demoNotice: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, backgroundColor: C.mintSoft, borderWidth: 1, borderColor: C.line, borderRadius: 12, marginTop: 18 },
  demoNoticeText: { flex: 1, color: C.ink, fontSize: 12, lineHeight: 18 },
});
