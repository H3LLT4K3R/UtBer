import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import { AppScaffold, C, Card, PageHeading, SectionHeading, TopBar } from "@/components/utber-ui";
import { routes, useTransit } from "@/services/transit-context";

export default function MoreScreen() {
  const { width } = useWindowDimensions();
  const { favoriteRoutes, notices, trip, authUser, signOut } = useTransit();
  const unread = notices.filter((notice) => !notice.read).length;
  const roleLabel = authUser?.role === "admin" ? "Administrador" : authUser?.role === "driver" ? "Conductor" : "Pasajero";
  const initial = authUser?.name?.trim().charAt(0).toUpperCase() || "U";
  return (
    <AppScaffold activeTab="more">
      <TopBar section="más" />
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}><Text style={styles.profileInitial}>{initial}</Text></View>
        <View style={{ flex: 1 }}><Text style={styles.profileName}>{authUser?.name || "Tu cuenta UtBer"}</Text><Text style={styles.profileType}>Cuenta activa · {roleLabel}</Text></View>
        <View style={styles.demoLabel}><View style={styles.demoDot} /><Text style={styles.demoText}>ACTIVA</Text></View>
      </View>

      <PageHeading eyebrow="Tu espacio" title="Más de UtBer" description="Tus trayectos, avisos y herramientas para cada rol." />

      <SectionHeading title="Accesos rápidos" />
      <View style={styles.shortcutGrid}>
        <Shortcut icon="notifications" title="Notificaciones" detail={unread ? `${unread} nuevas` : "Al día"} color={C.lime} onPress={() => router.push("/notifications")} style={width >= 1420 ? styles.shortcutDesktop : undefined} />
        <Shortcut icon="heart" title="Favoritos" detail={`${favoriteRoutes.length} rutas guardadas`} color={C.mintSoft} onPress={() => router.push("/routes")} style={width >= 1420 ? styles.shortcutDesktop : undefined} />
        <Shortcut icon="map" title="Explorar mapa" detail="Unidades y paradas" color={C.lime} onPress={() => router.push("/map")} style={width >= 1420 ? styles.shortcutDesktop : undefined} />
        <Shortcut icon="help-circle" title="Centro de ayuda" detail="Tips para viajar" color={C.mintSoft} onPress={() => router.push("/notifications")} style={width >= 1420 ? styles.shortcutDesktop : undefined} />
      </View>

      {authUser?.role === "driver" ? <>
      <SectionHeading title="Herramientas de conductor" />
      <Pressable onPress={() => router.push("/driver")} style={({ pressed }) => [styles.roleCard, styles.driverRole, pressed && styles.pressed]}>
        <View style={[styles.roleIcon, { backgroundColor: C.lime }]}><Ionicons name="car-sport" size={21} color="#FFFFFF" /></View>
        <View style={styles.roleCopy}><Text style={styles.roleTitle}>Conduzco una combi</Text><Text style={styles.roleDescription}>{trip ? `Tienes activa la Ruta ${trip.routeNumber}.` : "Inicia un recorrido y comparte tu GPS."}</Text></View>
        <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
      </Pressable>
      </> : null}
      {authUser?.role === "admin" ? <>
      <SectionHeading title="Herramientas de administración" />
      <Pressable onPress={() => router.push("/admin" as never)} style={({ pressed }) => [styles.roleCard, styles.adminRole, pressed && styles.pressed]}>
        <View style={[styles.roleIcon, { backgroundColor: C.mintSoft }]}><Ionicons name="settings" size={20} color={C.mintDark} /></View>
        <View style={styles.roleCopy}><Text style={styles.roleTitle}>Administración UtBer</Text><Text style={styles.roleDescription}>Gestiona rutas, unidades y conductores.</Text></View>
        <Ionicons name="arrow-forward" size={18} color={C.ink} />
      </Pressable>
      </> : null}

      <SectionHeading title="Tus rutas favoritas" action="Editar" onAction={() => router.push("/routes")} />
      <Card style={styles.favoritesCard}>
        {favoriteRoutes.length ? favoriteRoutes.map((number) => {
          const route = routes.find((item) => item.number === number);
          if (!route) return null;
          return <Pressable key={number} onPress={() => router.push({ pathname: "/map", params: { route: number } })} style={styles.favoriteRow}><View style={[styles.routeDot, { backgroundColor: route.color }]} /><Text style={styles.favoriteTitle}>Ruta {route.number}</Text><Text style={styles.favoriteDirection}>{route.name}</Text><Ionicons name="chevron-forward" size={16} color={C.muted} /></Pressable>;
        }) : <Text style={styles.noFavorites}>Guarda una ruta para verla aquí.</Text>}
      </Card>

      <Pressable onPress={() => { signOut(); router.replace("/login"); }} style={styles.logout}><Ionicons name="log-out-outline" size={17} color={C.coral} /><Text style={styles.logoutText}>Cerrar sesión</Text></Pressable>
    </AppScaffold>
  );
}

function Shortcut({ icon, title, detail, color, onPress, style }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; color: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.shortcut, style, pressed && styles.pressed]}><View style={[styles.shortcutIcon, { backgroundColor: color }]}><Ionicons name={icon} size={18} color="#FFFFFF" /></View><Text style={styles.shortcutTitle}>{title}</Text><Text style={styles.shortcutDetail}>{detail}</Text><Ionicons name="arrow-forward" size={14} color={C.muted} style={styles.shortcutArrow} /></Pressable>;
}

const styles = StyleSheet.create({
  profileCard: { flexDirection: "row", alignItems: "center", gap: 11, borderRadius: 21, backgroundColor: C.navy, padding: 15, marginBottom: 22 },
  profileAvatar: { width: 43, height: 43, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
  profileInitial: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  profileName: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  profileType: { color: "#B4C7C6", fontSize: 9, marginTop: 4 },
  demoLabel: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 10 },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.lime },
  demoText: { color: "#FFFFFF", fontSize: 8, fontWeight: "900", letterSpacing: 0.5 },
  shortcutGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  shortcut: { width: "48%", flexGrow: 1, minHeight: 107, position: "relative", padding: 13, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  shortcutDesktop: { width: "23.5%" },
  shortcutIcon: { width: 33, height: 33, borderRadius: 11, justifyContent: "center", alignItems: "center" },
  shortcutTitle: { color: C.ink, fontSize: 11, fontWeight: "800", marginTop: 10 },
  shortcutDetail: { color: C.muted, fontSize: 9, marginTop: 3 },
  shortcutArrow: { position: "absolute", right: 11, top: 13 },
  roleCard: { flexDirection: "row", alignItems: "center", gap: 11, padding: 13, borderRadius: 18, marginBottom: 8 },
  driverRole: { backgroundColor: C.mintSoft },
  adminRole: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1 },
  roleIcon: { width: 39, height: 39, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  roleCopy: { flex: 1 },
  roleTitle: { color: C.ink, fontSize: 12, fontWeight: "900" },
  roleDescription: { color: C.muted, fontSize: 9, lineHeight: 13, marginTop: 4 },
  favoritesCard: { paddingHorizontal: 12, paddingVertical: 2, borderRadius: 18 },
  favoriteRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderColor: C.line },
  routeDot: { width: 9, height: 9, borderRadius: 5 },
  favoriteTitle: { color: C.ink, fontSize: 10, fontWeight: "900" },
  favoriteDirection: { color: C.muted, fontSize: 9, flex: 1 },
  noFavorites: { color: C.muted, fontSize: 10, paddingVertical: 14 },
  authNote: { color: C.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 17 },
  logout: { minHeight: 45, marginTop: 22, borderRadius: 12, borderWidth: 1, borderColor: "rgba(217,109,98,0.35)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  logoutText: { color: C.coral, fontSize: 11, fontWeight: "800" },
  pressed: { opacity: 0.8 },
});
