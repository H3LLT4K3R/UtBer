import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { C } from "@/components/utber-ui";
import { useTransit } from "@/services/transit-context";

const roleOptions: { id: "user" | "driver"; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "user", label: "Pasajero", icon: "person-outline" },
  { id: "driver", label: "Conductor", icon: "bus-outline" },
];

export default function LoginScreen() {
  const { signIn } = useTransit();
  const [role, setRole] = React.useState<"user" | "driver">("user");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [visible, setVisible] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const submit = async () => {
    if (!email.trim() || !password) {
      setError("Escribe tu correo y contraseña para continuar.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const user = await signIn(email.trim(), password, role);
      router.replace(user.role === "admin" ? "/admin" : user.role === "driver" ? "/driver" : "/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.logo}><Ionicons name="bus" size={22} color="#FFFFFF" /></View>
          <View style={styles.brandBlock}><Text style={styles.brand}>utber</Text><Text style={styles.brandSub}>MOVILIDAD UNIVERSITARIA · UTTECAM</Text></View>
        </View>
        <View style={styles.rule} />
        <Text style={styles.kicker}>UNIVERSIDAD TECNOLÓGICA DE TECAMACHALCO</Text>
        <Text style={styles.title}>Tu campus, más cerca.</Text>
        <Text style={styles.subtitle}>Consulta rutas de combis, puntos de abordaje y unidades en tiempo real.</Text>

        <View style={styles.rolePanel}>
          <Text style={styles.label}>ENTRAR COMO</Text>
          <View style={styles.roles}>
            {roleOptions.map((option) => {
              const active = role === option.id;
              return <Pressable key={option.id} onPress={() => { setRole(option.id); setError(""); }} style={[styles.role, active && styles.roleActive]}>
                <Ionicons name={option.icon} size={16} color={active ? "#FFFFFF" : C.muted} />
                <Text style={[styles.roleText, active && styles.roleTextActive]}>{option.label}</Text>
              </Pressable>;
            })}
          </View>
        </View>

        <Text style={styles.label}>CORREO ELECTRÓNICO</Text>
        <Field icon="mail-outline">
          <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="nombre@correo.com" placeholderTextColor={C.muted} style={styles.input} value={email} />
        </Field>

        <View style={styles.labelRow}><Text style={styles.label}>CONTRASEÑA</Text><Pressable onPress={() => setError("Solicita un restablecimiento al equipo de UtBer.")}><Text style={styles.link}>¿La olvidaste?</Text></Pressable></View>
        <Field icon="lock-closed-outline">
          <TextInput autoComplete="password" onChangeText={setPassword} placeholder="Tu contraseña" placeholderTextColor={C.muted} secureTextEntry={!visible} style={styles.input} value={password} />
          <Pressable onPress={() => setVisible((current) => !current)} accessibilityLabel={visible ? "Ocultar contraseña" : "Mostrar contraseña"}><Ionicons color={C.muted} name={visible ? "eye-off-outline" : "eye-outline"} size={19} /></Pressable>
        </Field>

        <View style={styles.notice}><View style={styles.noticeIcon}><Ionicons color={C.mint} name="shield-checkmark-outline" size={16} /></View><Text style={styles.noticeText}><Text style={styles.bold}>Acceso seguro</Text>{"\n"}Tu sesión se mantiene en este dispositivo.</Text></View>
        {error ? <View style={styles.errorBox}><Ionicons name="alert-circle-outline" size={17} color={C.danger} /><Text style={styles.errorText}>{error}</Text></View> : null}

        <Pressable onPress={() => { void submit(); }} disabled={loading} style={({ pressed }) => [styles.button, loading && styles.buttonDisabled, pressed && styles.pressed]}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.buttonText}>Iniciar sesión</Text><Ionicons name="arrow-forward" size={18} color="#FFFFFF" /></>}
        </Pressable>

        <View style={styles.divider}><View style={styles.line} /><Text style={styles.dividerText}>TRANSPORTE PARA TODAS LAS PERSONAS</Text><View style={styles.line} /></View>
        <View style={styles.status}><View style={styles.statusDot} /><Text style={styles.statusText}>Servicio activo en Tecamachalco y alrededores</Text></View>
        <View style={styles.register}><Text style={styles.muted}>¿Aún no tienes cuenta?</Text><Pressable onPress={() => router.push("/register")}><Text style={styles.link}> Crear cuenta</Text></Pressable></View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ children, icon }: { children: React.ReactNode; icon: keyof typeof Ionicons.glyphMap }) {
  return <View style={styles.field}><Ionicons color={C.muted} name={icon} size={17} />{children}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, width: "100%", backgroundColor: C.canvas },
  content: { flexGrow: 1, width: "100%", maxWidth: 460, alignSelf: "center", paddingHorizontal: 24, paddingVertical: 28 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.mintDark },
  brandBlock: { gap: 1 },
  brand: { color: C.ink, fontSize: 24, fontWeight: "900", letterSpacing: -0.8 },
  brandSub: { color: C.muted, fontSize: 9, fontWeight: "700", letterSpacing: 1.1 },
  rule: { height: 1, backgroundColor: C.line, marginTop: 20, marginBottom: 24 },
  kicker: { color: C.mintDark, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  title: { color: C.ink, fontSize: 30, fontWeight: "900", letterSpacing: -0.9, marginTop: 6 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  rolePanel: { marginTop: 24 },
  label: { color: C.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.9, marginBottom: 8 },
  roles: { flexDirection: "row", gap: 7, padding: 4, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12 },
  role: { flex: 1, minHeight: 40, borderRadius: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  roleActive: { backgroundColor: C.mintDark },
  roleText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  roleTextActive: { color: "#FFFFFF" },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 18 },
  link: { color: C.mintDark, fontSize: 12, fontWeight: "800" },
  field: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  input: { flex: 1, minHeight: 48, color: C.ink, fontSize: 14 },
  notice: { marginTop: 16, borderRadius: 12, padding: 12, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.mintSoft, borderWidth: 1, borderColor: C.line },
  noticeIcon: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(36,118,83,0.12)" },
  noticeText: { flex: 1, color: C.muted, fontSize: 12, lineHeight: 16 },
  bold: { color: C.mint, fontWeight: "800" },
  errorBox: { marginTop: 12, borderRadius: 10, padding: 11, flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "#FDECEC", borderWidth: 1, borderColor: "#F5C2C0" },
  errorText: { flex: 1, color: C.danger, fontSize: 12, lineHeight: 17, fontWeight: "600" },
  button: { minHeight: 50, marginTop: 18, borderRadius: 12, backgroundColor: C.mintDark, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.82 },
  divider: { flexDirection: "row", alignItems: "center", gap: 9, marginVertical: 24 },
  line: { height: 1, flex: 1, backgroundColor: C.line },
  dividerText: { color: C.muted, fontSize: 8, fontWeight: "800", letterSpacing: 0.5 },
  status: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "center" },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.mint },
  statusText: { color: C.muted, fontSize: 10 },
  register: { flexDirection: "row", justifyContent: "center", marginTop: 29 },
  muted: { color: C.muted, fontSize: 11 },
});
