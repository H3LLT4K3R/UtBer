import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppScaffold, C, Card, PageHeading, SectionHeading, TopBar } from "@/components/utber-ui";
import { routes, useTransit } from "@/services/transit-context";

export default function NotificationsScreen() {
  const { notices, markNoticesRead, alerts, setRouteAlert } = useTransit();
  const unread = notices.filter((notice) => !notice.read).length;
  const activeAlerts = routes.filter((route) => alerts[route.number] !== undefined && alerts[route.number] !== null);
  return (
    <AppScaffold activeTab="more">
      <TopBar section="avisos" back />
      <View style={styles.headingRow}><View style={{ flex: 1 }}><PageHeading eyebrow="Tu viaje, en orden" title="Notificaciones" description="Avisos y novedades de tus trayectos UtBer." /></View>{unread ? <Pressable onPress={markNoticesRead} style={styles.readButton}><Text style={styles.readText}>Marcar leídas</Text></Pressable> : null}</View>

      <SectionHeading title="Tus alertas de llegada" action="Ver mapa" onAction={() => router.push("/map")} />
      {activeAlerts.length ? <View style={styles.alertList}>{activeAlerts.map((route) => <Card key={route.number} style={styles.alertCard}><View style={[styles.alertIcon, { backgroundColor: `${route.color}22` }]}><Ionicons name="notifications" size={17} color={route.color} /></View><View style={{ flex: 1 }}><Text style={styles.alertTitle}>Ruta {route.number} · {route.name}</Text><Text style={styles.alertSub}>Aviso en la app a {alerts[route.number]} min de llegada</Text></View><Pressable onPress={() => setRouteAlert(route.number, null)} style={styles.pauseButton}><Text style={styles.pauseText}>Pausar</Text></Pressable></Card>)}</View> : <Card style={styles.emptyAlert}><View style={styles.emptyAlertIcon}><Ionicons name="alarm-outline" size={18} color={C.mintDark} /></View><View style={{ flex: 1 }}><Text style={styles.emptyAlertTitle}>Todavía no tienes avisos</Text><Text style={styles.emptyAlertBody}>Activa una alerta desde el mapa y UtBer la guardará aquí.</Text></View><Pressable onPress={() => router.push("/map")}><Ionicons name="arrow-forward" size={17} color={C.mintDark} /></Pressable></Card>}

      <SectionHeading title="Actividad reciente" />
      {notices.length ? <View style={styles.noticeList}>{notices.map((notice, index) => <View key={notice.id} style={[styles.noticeRow, !notice.read && styles.noticeUnread]}><View style={[styles.noticeIcon, index === 0 ? styles.noticeIconMint : null]}><Ionicons name={index === 0 ? "sparkles" : "information-circle-outline"} size={16} color={index === 0 ? C.mintDark : C.muted} /></View><View style={{ flex: 1 }}><View style={styles.noticeTop}><Text style={styles.noticeTitle}>{notice.title}</Text><Text style={styles.noticeTime}>{notice.time}</Text></View><Text style={styles.noticeBody}>{notice.body}</Text></View>{!notice.read ? <View style={styles.unreadDot} /> : null}</View>)}</View> : <Card style={styles.emptyNotices}><Ionicons name="checkmark-done-circle-outline" size={27} color={C.mintDark} /><Text style={styles.emptyNoticeTitle}>Todo al día</Text><Text style={styles.emptyNoticeBody}>No tienes avisos nuevos.</Text></Card>}

      <View style={styles.permissionCard}><View style={styles.permissionIcon}><Ionicons name="phone-portrait-outline" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.permissionTitle}>Avisos dentro de la app</Text><Text style={styles.permissionBody}>La beta guarda tus preferencias y muestra novedades mientras la app está abierta. Las notificaciones del sistema se activarán en otra etapa.</Text></View></View>
    </AppScaffold>
  );
}

const styles = StyleSheet.create({
  headingRow: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  readButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 11, backgroundColor: C.mintSoft, marginTop: 17 },
  readText: { color: C.mintDark, fontSize: 8, fontWeight: "900" },
  alertList: { gap: 8 },
  alertCard: { padding: 12, borderRadius: 17, flexDirection: "row", alignItems: "center", gap: 9 },
  alertIcon: { height: 34, width: 34, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  alertTitle: { color: C.ink, fontSize: 10, fontWeight: "800" },
  alertSub: { color: C.muted, fontSize: 8, marginTop: 4 },
  pauseButton: { paddingHorizontal: 8, paddingVertical: 6, backgroundColor: C.canvas, borderRadius: 9 },
  pauseText: { color: C.muted, fontSize: 8, fontWeight: "800" },
  emptyAlert: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, borderRadius: 17 },
  emptyAlertIcon: { height: 34, width: 34, borderRadius: 12, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  emptyAlertTitle: { color: C.ink, fontSize: 10, fontWeight: "800" },
  emptyAlertBody: { color: C.muted, fontSize: 8, lineHeight: 12, marginTop: 3 },
  noticeList: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 19, overflow: "hidden" },
  noticeRow: { minHeight: 78, flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 13, borderBottomWidth: 1, borderColor: C.line },
  noticeUnread: { backgroundColor: C.mintSoft },
  noticeIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  noticeIconMint: { backgroundColor: C.mintSoft },
  noticeTop: { flexDirection: "row", alignItems: "center", gap: 7 },
  noticeTitle: { flex: 1, color: C.ink, fontSize: 10, fontWeight: "900" },
  noticeTime: { color: C.muted, fontSize: 8 },
  noticeBody: { color: C.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.mint, marginTop: 5 },
  emptyNotices: { alignItems: "center", padding: 20 },
  emptyNoticeTitle: { color: C.ink, fontWeight: "900", fontSize: 12, marginTop: 8 },
  emptyNoticeBody: { color: C.muted, fontSize: 9, marginTop: 3 },
  permissionCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, backgroundColor: C.mintSoft, borderRadius: 16, marginTop: 18 },
  permissionIcon: { height: 35, width: 35, borderRadius: 12, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
  permissionTitle: { color: C.ink, fontSize: 10, fontWeight: "900" },
  permissionBody: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 3 },
});
