import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTransit } from "@/services/transit-context";

export const C = {
  ink: "#242124",      // Charcoal: texto y elementos oscuros
  navy: "#4A111A",     // Deep Wine: encabezados y fondos oscuros
  muted: "#6E5A5D",    // Texto secundario sobre Off White / Soft Blush
  canvas: "#F8F7F6",   // Off White: fondo general
  card: "#FFFFFF",     // Tarjetas limpias sobre Off White
  line: "#E4D4D6",     // Borde discreto derivado de Dusty Rose
  dusty: "#D8A6AB",    // Dusty Rose: acentos secundarios
  mint: "#247653",     // Forest Green: combis disponibles y viajes confirmados
  mintDark: "#701B27", // Burgundy Red: botones principales, navegacion y marca
  mintSoft: "#F5EEEE", // Soft Blush: fondos suaves y etiquetas
  lime: "#923541",     // Muted Crimson: estados activos y detalles
  coral: "#923541",    // Muted Crimson: acentos y alertas suaves
  blue: "#701B27",     // Burgundy Red
  amber: "#B4691E",    // Advertencias legibles en fondo claro
  danger: "#B42318",   // Errores
};

type Tab = "home" | "routes" | "map" | "more";

const NAV_ITEMS: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; href: "/" | "/routes" | "/map" | "/more" }[] = [
  { id: "home", label: "Inicio", icon: "home", href: "/" },
  { id: "routes", label: "Rutas", icon: "git-branch", href: "/routes" },
  { id: "map", label: "Mapa", icon: "map", href: "/map" },
  { id: "more", label: "Más", icon: "grid", href: "/more" },
];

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
  const tablet = width >= 768;
  const desktop = width >= 960;
  const showNav = authUser?.role === "user";

  return (
    <SafeAreaView style={[styles.safe, variant === "dark" && styles.safeDark]}>
      <View style={styles.shell}>
        {showNav && desktop ? <SidebarNav active={activeTab} /> : null}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            tablet && styles.contentTablet,
            desktop && styles.contentDesktop,
            (!showNav || desktop) && styles.contentNoNav,
            contentStyle,
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.innerContainer}>{children}</View>
        </ScrollView>
      </View>
      {showNav && !desktop ? <BottomNav active={activeTab} variant={variant} /> : null}
    </SafeAreaView>
  );
}

function SidebarNav({ active }: { active: Tab }) {
  const { authUser } = useTransit();
  return (
    <View style={styles.sidebar}>
      <View style={styles.sidebarBrand}>
        <View style={styles.brandMark}>
          <Ionicons name="bus" size={18} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>utber</Text>
          <Text style={styles.sidebarSub}>UTTECAM · Movilidad</Text>
        </View>
      </View>

      <View style={styles.sidebarDivider} />

      <View style={styles.sidebarList}>
        {NAV_ITEMS.map((item) => {
          const selected = active === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => router.push(item.href as never)}
              style={({ pressed }) => [
                styles.sidebarItem,
                selected && styles.sidebarItemActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={selected ? item.icon : (`${item.icon}-outline` as keyof typeof Ionicons.glyphMap)}
                size={19}
                color={selected ? "#FFFFFF" : C.muted}
              />
              <Text style={[styles.sidebarLabel, selected && styles.sidebarLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.sidebarFooter}>
        <View style={styles.sidebarUser}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{authUser?.name?.trim().charAt(0).toUpperCase() || "U"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sidebarUserName} numberOfLines={1}>{authUser?.name || "Estudiante"}</Text>
            <Text style={styles.sidebarUserRole}>Comunidad UTTECAM</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

export function TopBar({ section, back = false, variant = "light" }: { section?: string; back?: boolean; variant?: "light" | "dark" }) {
  const { width } = useWindowDimensions();
  const desktop = width >= 960;
  const { notices, authUser } = useTransit();
  const unread = notices.filter((notice) => !notice.read).length;
  const initial = authUser?.name?.trim().charAt(0).toUpperCase() || "U";
  const showBrand = !desktop || authUser?.role !== "user";

  return (
    <View style={[styles.topbar, variant === "dark" && styles.topbarDark]}>
      <View style={styles.brandGroup}>
        {back ? (
          <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Regresar">
            <Ionicons name="arrow-back" size={20} color={C.ink} />
          </Pressable>
        ) : null}
        {showBrand ? (
          <>
            <View style={styles.brandMark}>
              <Ionicons name="bus" size={17} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brand}>utber</Text>
              <Text style={styles.brandCampus}>UTTECAM · Tecamachalco</Text>
            </View>
          </>
        ) : null}
        {section ? (
          <View style={styles.sectionPill}>
            <Text style={styles.sectionLabel}>{section.toUpperCase()}</Text>
          </View>
        ) : null}
      </View>
      {authUser?.role !== "driver" ? (
        <View style={styles.topActions}>
          <Pressable
            onPress={() => router.push("/notifications")}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityLabel="Notificaciones"
          >
            <Ionicons name="notifications-outline" size={19} color={C.ink} />
            {unread > 0 ? <View style={styles.badgeDot} /> : null}
          </Pressable>
          <Pressable
            onPress={() => router.push("/more" as never)}
            style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
            accessibilityLabel="Más opciones"
          >
            <Text style={styles.avatarText}>{initial}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function BottomNav({ active, variant = "light" }: { active: Tab; variant?: "light" | "dark" }) {
  const { authUser } = useTransit();
  if (authUser?.role === "driver" || authUser?.role === "admin") return null;

  return (
    <View style={[styles.bottomNav, variant === "dark" && styles.bottomNavDark]}>
      {NAV_ITEMS.map((item) => {
        const selected = active === item.id;
        return (
          <Pressable key={item.id} onPress={() => router.push(item.href as never)} style={styles.navItem}>
            <View style={[styles.navIconBox, selected && styles.navIconBoxActive]}>
              <Ionicons
                name={selected ? item.icon : (`${item.icon}-outline` as keyof typeof Ionicons.glyphMap)}
                size={19}
                color={selected ? "#FFFFFF" : C.muted}
              />
            </View>
            <Text style={[styles.navLabel, selected && styles.navLabelActive]}>{item.label}</Text>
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
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RouteMark({ number, color, size = 40 }: { number: string; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        backgroundColor: C.mintSoft,
        borderWidth: 1.5,
        borderColor: C.dusty,
        borderLeftWidth: 4,
        borderLeftColor: C.mintDark,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: C.navy,
          fontWeight: "800",
          fontSize: number.length > 2 ? 11 : 13,
          letterSpacing: 0.3,
        }}
      >
        {number}
      </Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  title,
  icon,
  onPress,
  disabled = false,
}: {
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.primaryButton, disabled && styles.disabledButton, pressed && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={18} color="#FFFFFF" /> : null}
      <Text style={styles.primaryButtonText}>{title}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  icon,
  onPress,
  disabled = false,
}: {
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.secondaryButton, disabled && styles.disabledButton, pressed && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={17} color={C.mintDark} /> : null}
      <Text style={styles.secondaryButtonText}>{title}</Text>
    </Pressable>
  );
}

export function LabelPill({ children, color = C.mint, soft = C.mintSoft }: { children: React.ReactNode; color?: string; soft?: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: soft }]}>
      <View style={[styles.pillDot, { backgroundColor: color }]} />
      <Text style={[styles.pillText, { color }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, width: "100%", backgroundColor: C.canvas },
  safeDark: { backgroundColor: C.canvas },
  shell: { flex: 1, flexDirection: "row", width: "100%" },
  scroll: { flex: 1 },
  content: {
    width: "100%",
    backgroundColor: C.canvas,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 96,
  },
  contentTablet: { paddingHorizontal: 28, paddingTop: 16 },
  contentDesktop: { paddingHorizontal: 36, paddingTop: 22, paddingBottom: 40 },
  contentNoNav: { paddingBottom: 32 },
  innerContainer: { width: "100%", maxWidth: 1120, alignSelf: "center" },

  sidebar: {
    width: 244,
    backgroundColor: C.card,
    borderRightWidth: 1,
    borderRightColor: C.line,
    paddingHorizontal: 16,
    paddingVertical: 22,
    justifyContent: "space-between",
  },
  sidebarBrand: { flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 4 },
  sidebarSub: { color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 1 },
  sidebarDivider: { height: 1, backgroundColor: C.line, marginVertical: 18 },
  sidebarList: { flex: 1, gap: 6 },
  sidebarItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
  },
  sidebarItemActive: { backgroundColor: C.mintDark },
  sidebarLabel: { fontSize: 14, fontWeight: "600", color: C.muted },
  sidebarLabelActive: { color: "#FFFFFF", fontWeight: "700" },
  sidebarFooter: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14 },
  sidebarUser: { flexDirection: "row", alignItems: "center", gap: 10 },
  sidebarUserName: { fontSize: 13, fontWeight: "700", color: C.ink },
  sidebarUserRole: { fontSize: 11, color: C.muted },

  topbar: {
    minHeight: 48,
    marginBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topbarDark: { marginBottom: 16 },
  brandGroup: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.mintDark,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { color: C.ink, fontSize: 19, fontWeight: "900", letterSpacing: -0.6, lineHeight: 21 },
  brandCampus: { color: C.muted, fontSize: 10, fontWeight: "700", letterSpacing: 0.4 },
  sectionPill: {
    backgroundColor: C.mintSoft,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sectionLabel: { color: C.mintDark, fontSize: 10, fontWeight: "800", letterSpacing: 0.9 },
  backButton: { height: 38, width: 38, borderRadius: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.line,
  },
  badgeDot: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.lime,
    borderWidth: 1,
    borderColor: C.card,
  },
  avatar: {
    height: 36,
    width: 36,
    borderRadius: 10,
    backgroundColor: C.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },

  bottomNav: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    minHeight: 66,
    backgroundColor: "rgba(248,247,246,0.97)",
    borderTopColor: C.line,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 8,
  },
  bottomNavDark: { backgroundColor: "rgba(248,247,246,0.97)", borderTopColor: C.line },
  navItem: { minWidth: 64, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 3 },
  navIconBox: { width: 40, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  navIconBoxActive: { backgroundColor: C.mintDark },
  navLabel: { fontSize: 11, color: C.muted, fontWeight: "600" },
  navLabelActive: { color: C.mintDark, fontWeight: "800" },

  pageHeading: { marginBottom: 18 },
  eyebrow: { fontSize: 11, fontWeight: "800", color: C.mintDark, letterSpacing: 1.2, marginBottom: 5 },
  pageTitle: { color: C.ink, fontSize: 28, fontWeight: "900", letterSpacing: -0.7 },
  pageDescription: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 22, marginBottom: 12 },
  sectionTitle: { color: C.ink, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  sectionAction: { color: C.mintDark, fontSize: 13, fontWeight: "700" },

  card: {
    backgroundColor: C.card,
    borderColor: C.line,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    shadowColor: "#242124",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: C.mintDark,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  secondaryButton: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: C.mintSoft,
    borderWidth: 1,
    borderColor: C.dusty,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: C.mintDark, fontSize: 14, fontWeight: "700" },
  disabledButton: { opacity: 0.5 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: "800" },
});
