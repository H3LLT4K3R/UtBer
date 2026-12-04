import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { C } from "@/components/utber-ui";
import { useTransit } from "@/services/transit-context";

export default function RegisterScreen() {
  const { register } = useTransit();
  const [role, setRole] = React.useState<"user" | "driver">("user");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmation, setConfirmation] = React.useState("");
  const [visible, setVisible] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const passwordChecks = [
    { label: "8 caracteres", valid: password.length >= 8 },
    { label: "Una minúscula", valid: /[a-z]/.test(password) },
    { label: "Una mayúscula", valid: /[A-Z]/.test(password) },
    { label: "Un número", valid: /\d/.test(password) },
    { label: "Un símbolo", valid: /[^A-Za-z0-9]/.test(password) },
  ];
  const passwordIsValid = passwordChecks.every((item) => item.valid);

  const submit = async () => {
    if (!name.trim() || !email.trim() || !password || !confirmation) return setError("Completa todos los campos.");
    if (!passwordIsValid) return setError("Completa los requisitos de seguridad de la contraseña.");
    if (password !== confirmation) return setError("Las contraseñas no coinciden.");
    if (!accepted) return setError("Acepta los términos para crear tu cuenta.");
    setLoading(true);
    setError("");
    try {
      const user = await register({ name: name.trim(), email: email.trim(), password, role });
      router.replace(user.role === "driver" ? "/driver" : "/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo crear la cuenta.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}><Pressable onPress={() => router.replace("/login")} style={styles.back}><Ionicons color={C.ink} name="arrow-back" size={20} /></Pressable><Text style={styles.topTitle}>CREAR CUENTA</Text><View style={styles.topMark}><Ionicons color="#FFFFFF" name="person-add-outline" size={16} /></View></View>
        <View style={styles.rule} />
        <Text style={styles.kicker}>UN SOLO ACCESO PARA TODA LA CIUDAD</Text>
        <Text style={styles.title}>Muévete a tu manera.</Text>
        <Text style={styles.subtitle}>Crea una cuenta para consultar rutas o compartir recorridos.</Text>

        <Text style={styles.label}>QUIERO USAR UTBER COMO</Text>
        <View style={styles.roles}>
          <Pressable onPress={() => setRole("user")} style={[styles.role, role === "user" && styles.roleActive]}><Ionicons name="person-outline" size={17} color={role === "user" ? "#FFFFFF" : C.muted} /><Text style={[styles.roleTitle, role === "user" && styles.roleTitleActive]}>Pasajero</Text><Text style={[styles.roleDescription, role === "user" && styles.roleDescriptionActive]}>Consultar y planear viajes</Text></Pressable>
          <Pressable onPress={() => setRole("driver")} style={[styles.role, role === "driver" && styles.roleActive]}><Ionicons name="bus-outline" size={17} color={role === "driver" ? "#FFFFFF" : C.muted} /><Text style={[styles.roleTitle, role === "driver" && styles.roleTitleActive]}>Conductor</Text><Text style={[styles.roleDescription, role === "driver" && styles.roleDescriptionActive]}>Compartir ubicación de ruta</Text></Pressable>
        </View>

        <Text style={styles.label}>NOMBRE COMPLETO</Text>
        <Field icon="person-outline"><TextInput autoCapitalize="words" onChangeText={setName} placeholder="Ej. Ana Lucía Morales" placeholderTextColor={C.muted} style={styles.input} value={name} /></Field>
        <Text style={styles.label}>CORREO ELECTRÓNICO</Text>
        <Field icon="mail-outline"><TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="correo@ejemplo.com" placeholderTextColor={C.muted} style={styles.input} value={email} /></Field>
        <Text style={styles.label}>CONTRASEÑA</Text>
        <Field icon="lock-closed-outline"><TextInput onChangeText={setPassword} placeholder="Mínimo 8 caracteres" placeholderTextColor={C.muted} secureTextEntry={!visible} style={styles.input} value={password} /><Pressable onPress={() => setVisible((current) => !current)}><Ionicons color={C.muted} name={visible ? "eye-off-outline" : "eye-outline"} size={19} /></Pressable></Field>
        <PasswordChecklist checks={passwordChecks} />
        <Text style={styles.label}>CONFIRMAR CONTRASEÑA</Text>
        <Field icon="checkmark-circle-outline"><TextInput onChangeText={setConfirmation} placeholder="Repite tu contraseña" placeholderTextColor={C.muted} secureTextEntry={!visible} style={styles.input} value={confirmation} /></Field>

        <Pressable onPress={() => setAccepted((current) => !current)} style={styles.terms}><View style={[styles.checkbox, accepted && styles.checkboxActive]}>{accepted ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}</View><Text style={styles.termsText}>Acepto los términos de uso y el aviso de privacidad de UtBer.</Text></Pressable>
        {error ? <View style={styles.errorBox}><Ionicons name="alert-circle-outline" size={17} color={C.danger} /><Text style={styles.errorText}>{error}</Text></View> : null}
        <View style={styles.notice}><Ionicons color={C.mint} name={role === "driver" ? "navigate-outline" : "map-outline"} size={18} /><Text style={styles.noticeText}>{role === "driver" ? "Podrás compartir tu recorrido y actualizar la ocupación de tu unidad." : "Tendrás acceso a rutas, paradas, destinos y avisos de la red."}</Text></View>
        <Pressable onPress={() => { void submit(); }} disabled={loading} style={({ pressed }) => [styles.button, loading && styles.buttonDisabled, pressed && styles.pressed]}>{loading ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.buttonText}>Crear mi cuenta</Text><Ionicons name="arrow-forward" size={18} color="#FFFFFF" /></>}</Pressable>
        <View style={styles.login}><Text style={styles.muted}>¿Ya tienes cuenta?</Text><Pressable onPress={() => router.replace("/login")}><Text style={styles.link}> Iniciar sesión</Text></Pressable></View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ children, icon }: { children: React.ReactNode; icon: keyof typeof Ionicons.glyphMap }) {
  return <View style={styles.field}><Ionicons color={C.muted} name={icon} size={17} />{children}</View>;
}

function PasswordChecklist({ checks }: { checks: { label: string; valid: boolean }[] }) {
  return <View style={styles.passwordChecklist} accessibilityLabel="Requisitos de la contraseña">
    {checks.map((check) => <View key={check.label} style={styles.passwordRule}>
      <Ionicons name={check.valid ? "checkmark-circle" : "ellipse-outline"} size={14} color={check.valid ? C.mint : C.muted} />
      <Text style={[styles.passwordRuleText, check.valid && styles.passwordRuleTextValid]}>{check.valid ? "Listo" : "Falta"}: {check.label}</Text>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, width: "100%", backgroundColor: C.canvas },
  content: { flexGrow: 1, width: "100%", maxWidth: 540, alignSelf: "center", paddingHorizontal: 24, paddingVertical: 20 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  topTitle: { color: C.muted, fontSize: 10, letterSpacing: 1.4, fontWeight: "800" },
  topMark: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
  rule: { height: 1, backgroundColor: C.line, marginTop: 20, marginBottom: 27 },
  kicker: { color: C.mint, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  title: { color: C.ink, fontSize: 30, fontWeight: "800", letterSpacing: -1, marginTop: 8 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 27 },
  label: { color: C.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.9, marginTop: 18, marginBottom: 8 },
  roles: { flexDirection: "row", gap: 8 },
  role: { flex: 1, minHeight: 80, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, gap: 5 },
  roleActive: { backgroundColor: C.lime, borderColor: C.lime },
  roleTitle: { color: C.ink, fontSize: 12, fontWeight: "800" },
  roleTitleActive: { color: "#FFFFFF" },
  roleDescription: { color: C.muted, fontSize: 9, lineHeight: 13 },
  roleDescriptionActive: { color: "#F2D9DB" },
  field: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  input: { flex: 1, minHeight: 48, color: C.ink, fontSize: 13 },
  passwordChecklist: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9, paddingHorizontal: 2 },
  passwordRule: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: "46%" },
  passwordRuleText: { color: C.muted, fontSize: 9 },
  passwordRuleTextValid: { color: C.mint },
  terms: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 19 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  checkboxActive: { backgroundColor: C.mint, borderColor: C.mint },
  termsText: { flex: 1, color: C.muted, fontSize: 10, lineHeight: 15 },
  errorBox: { marginTop: 12, borderRadius: 10, padding: 11, flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "rgba(211,94,99,0.14)" },
  errorText: { flex: 1, color: "#F1A6A7", fontSize: 11, lineHeight: 16 },
  notice: { marginTop: 15, borderRadius: 12, padding: 12, backgroundColor: C.mintSoft, flexDirection: "row", gap: 10, alignItems: "center" },
  noticeText: { flex: 1, color: C.muted, fontSize: 10, lineHeight: 15 },
  button: { minHeight: 52, borderRadius: 12, marginTop: 17, backgroundColor: C.lime, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.82 },
  login: { flexDirection: "row", justifyContent: "center", marginTop: 27 },
  muted: { color: C.muted, fontSize: 11 },
  link: { color: C.mint, fontSize: 11, fontWeight: "800" },
});
