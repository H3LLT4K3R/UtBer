import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTransit } from "@/services/transit-context";

export const C = {
  ink: "#F5F7FF",
  navy: "#080B1B",
  muted: "#909ABC",
  canvas: "#080B16",
  card: "#11172A",
  line: "#252D4B",
  mint: "#35D6B5",
  mintDark: "#6B5CFF",
  mintSoft: "#201C45",
  lime: "#7B4DFF",
  coral: "#FF6E86",
  blue: "#4A8DFF",
  amber: "#FFB45F",
  danger: "#FF657A",
};

type Tab = "home" | "routes" | "map" | "more";

export function AppScaffold({
  children,
  activeTab,
  contentStyle,
  variant = "light",
}: {
  children: React.ReactNode;
  activeTab: Tab;
  contentStyle?: StyleProp<ViewStyle>;
  variant?: "light" | "dark";
}) {
  const { width } = useWindowDimensions();
  const { authUser } = useTransit();
  const tablet = width >= 820;
  const desktop = width >= 1280;
  const showBottomNav = authUser?.role === "user";
  return (
    <SafeAreaView style={[styles.safe, variant === "dark" && styles.safeDark]}>
      <ScrollView contentContainerStyle={[styles.content, tablet && styles.contentTablet, desktop && styles.contentDesktop, !showBottomNav && styles.contentNoNav, variant === "dark" && styles.contentDark, contentStyle]} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      {showBottomNav ? <BottomNav active={activeTab} variant={variant} /> : null}
    </SafeAreaView>
  );
}

export function TopBar({ section, back = false, variant = "light" }: { section?: string; back?: boolean; variant?: "light" | "dark" }) {
  const { notices, authUser } = useTransit();
  const unread = notices.filter((notice) => !notice.read).length;
  const initial = authUser?.name?.trim().charAt(0).toUpperCase() || "U";
  return (
    <View style={[styles.topbar, variant === "dark" && styles.topbarDark]}>
      <View style={styles.brandGroup}>
        {back ? (
          <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Regresar">
            <Ionicons name="arrow-back" size={20} color={variant === "dark" ? "#F5F7FB" : C.ink} />
          </Pressable>
        ) : null}
        <View style={styles.brandMark}><Ionicons name="bus" size={18} color="#FFFFFF" /></View>
        <Text style={[styles.brand, variant === "dark" && styles.brandDark]}>utber</Text>
        {section ? <Text style={[styles.sectionLabel, variant === "dark" && styles.sectionLabelDark]}>{section.toUpperCase()}</Text> : null}
      </View>
      {authUser?.role !== "driver" ? <View style={styles.topActions}>
        <Pressable onPress={() => router.push("/notifications")} style={[styles.iconButton, variant === "dark" && styles.iconButtonDark]} accessibilityLabel="Notificaciones">
          <Ionicons name="notifications-outline" size={19} color={variant === "dark" ? "#F5F7FB" : C.ink} />
          {unread > 0 ? <View style={styles.badgeDot} /> : null}
        </Pressable>
        <Pressable onPress={() => router.push("/more" as never)} style={[styles.avatar, variant === "dark" && styles.avatarDark]} accessibilityLabel="Más opciones">
          <Text style={styles.avatarText}>{initial}</Text>
        </Pressable>
      </View> : null}
    </View>
  );
}

export function BottomNav({ active, variant = "light" }: { active: Tab; variant?: "light" | "dark" }) {
  const { authUser } = useTransit();
  if (authUser?.role === "driver" || authUser?.role === "admin") return null;
  const items: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; href: "/" | "/routes" | "/map" | "/more" }[] = [
    { id: "home", label: "Inicio", icon: "home", href: "/" },
    { id: "routes", label: "Rutas", icon: "git-branch", href: "/routes" },
    { id: "map", label: "Mapa", icon: "map", href: "/map" },
    { id: "more", label: "Más", icon: "grid", href: "/more" },
  ];
  return (
    <View style={[styles.bottomNav, variant === "dark" && styles.bottomNavDark]}>
      {items.map((item) => {
        const selected = active === item.id;
        return (
          <Pressable key={item.id} onPress={() => router.push(item.href as never)} style={styles.navItem}>
            <View style={[styles.navIconBox, variant === "dark" && styles.navIconBoxDark, selected && (variant === "dark" ? styles.navIconBoxActiveDark : styles.navIconBoxActive)]}>
              <Ionicons name={selected ? item.icon : `${item.icon}-outline` as keyof typeof Ionicons.glyphMap} size={19} color={selected ? "#FFFFFF" : (variant === "dark" ? "#8794AE" : C.muted)} />
            </View>
            <Text style={[styles.navLabel, variant === "dark" && styles.navLabelDark, selected && (variant === "dark" ? styles.navLabelActiveDark : styles.navLabelActive)]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PageHeading({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <View style={styles.pageHeading}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}
      <Text style={styles.pageTitle}>{title}</Text>
      {description ? <Text style={styles.pageDescription}>{description}</Text> : null}
    </View>
  );
}

export function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

export function RouteMark({ number, color, size = 42 }: { number: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: number.length > 2 ? 11 : 13 }}>{number}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({ title, icon, onPress, disabled = false }: { title: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.primaryButton, disabled && styles.disabledButton, pressed && styles.pressed]}>
      {icon ? <Ionicons name={icon} size={18} color="#FFFFFF" /> : null}
      <Text style={styles.primaryButtonText}>{title}</Text>
    </Pressable>
  );
}

export function LabelPill({ children, color = C.mint, soft = C.mintSoft }: { children: React.ReactNode; color?: string; soft?: string }) {
  return <View style={[styles.pill, { backgroundColor: soft }]}><View style={[styles.pillDot, { backgroundColor: color }]} /><Text style={[styles.pillText, { color }]}>{children}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, width: "100%", alignSelf: "center", backgroundColor: C.canvas },
  safeDark: { backgroundColor: C.canvas },
  content: { width: "100%", maxWidth: 1480, alignSelf: "center", backgroundColor: C.canvas, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 120 },
  contentDark: { backgroundColor: C.canvas },
  contentTablet: { maxWidth: 1200, paddingHorizontal: 28, paddingTop: 18 },
  contentDesktop: { maxWidth: 1480, paddingHorizontal: 40, paddingTop: 24, paddingBottom: 132 },
  contentNoNav: { paddingBottom: 28 },
  topbar: { minHeight: 48, marginBottom: 21, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topbarDark: { marginBottom: 17 },
  brandGroup: { flexDirection: "row", alignItems: "center", gap: 9 },
  brandMark: { width: 33, height: 33, borderRadius: 12, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
  brand: { color: C.ink, fontSize: 20, fontWeight: "900", letterSpacing: -0.8 },
  brandDark: { color: "#F5F7FB" },
  sectionLabel: { color: C.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.3, marginLeft: 6 },
  sectionLabelDark: { color: "#8995AD" },
  backButton: { height: 36, width: 34, alignItems: "center", justifyContent: "center", marginRight: 1 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 11 },
  iconButton: { width: 38, height: 38, borderRadius: 14, backgroundColor: C.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line },
  iconButtonDark: { backgroundColor: "#151B32", borderColor: C.line },
  badgeDot: { position: "absolute", right: 7, top: 7, width: 7, height: 7, borderRadius: 4, backgroundColor: C.coral, borderWidth: 1, borderColor: C.card },
  avatar: { height: 36, width: 36, borderRadius: 18, backgroundColor: C.navy, alignItems: "center", justifyContent: "center" },
  avatarDark: { backgroundColor: C.lime },
  avatarText: { color: C.lime, fontSize: 13, fontWeight: "900" },
  bottomNav: { position: "absolute", bottom: 0, left: 0, right: 0, minHeight: 69, backgroundColor: "rgba(13,22,39,0.98)", borderTopColor: C.line, borderTopWidth: 1, flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingHorizontal: 8, paddingTop: 5, paddingBottom: 7 },
  bottomNavDark: { backgroundColor: "rgba(13,22,39,0.98)", borderTopColor: C.line },
  navItem: { minWidth: 64, alignItems: "center", gap: 2 },
  navIconBox: { width: 38, height: 29, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  navIconBoxActive: { backgroundColor: C.mintDark },
  navIconBoxDark: { backgroundColor: "transparent" },
  navIconBoxActiveDark: { backgroundColor: C.mintDark },
  navLabel: { fontSize: 10, color: C.muted, fontWeight: "600" },
  navLabelDark: { color: "#8794AE" },
  navLabelActive: { color: C.mintDark, fontWeight: "800" },
  navLabelActiveDark: { color: "#EDE9FF", fontWeight: "800" },
  pageHeading: { marginBottom: 18 },
  eyebrow: { fontSize: 10, fontWeight: "900", color: C.mintDark, letterSpacing: 1.4, marginBottom: 7 },
  pageTitle: { color: C.ink, fontSize: 31, fontWeight: "900", letterSpacing: -0.9 },
  pageDescription: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 25, marginBottom: 12 },
  sectionTitle: { color: C.ink, fontSize: 18, fontWeight: "800", letterSpacing: -0.25 },
  sectionAction: { color: C.mintDark, fontSize: 12, fontWeight: "800" },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 22, padding: 16 },
  primaryButton: { minHeight: 49, borderRadius: 16, backgroundColor: C.lime, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 9, paddingHorizontal: 17 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  disabledButton: { opacity: 0.5 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 10, fontWeight: "800" },
});
