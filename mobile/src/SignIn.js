import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { t } from "@/lib/i18n";
import { confirmEmailCode, sendEmailCode, signIn, signInWithGoogle, signUp, startDemo } from "./backend";
import { colors } from "./theme";
import { Field, Txt } from "./ui";

// Sign-in: email and password, a new account, a code by email, or Google
// (letter P; it works once Google is switched on in Appwrite, §2.2).
const messages = {
  user_invalid_credentials: "البريد أو كلمة المرور غير صحيحة.",
  user_already_exists: "لهذا البريد حساب. ادخل بكلمة المرور أو برمز البريد.",
  user_invalid_token: "الرمز غير صحيح أو انتهت صلاحيته.",
  general_rate_limit_exceeded: "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.",
  general_argument_invalid: "تحقق من البريد، وكلمة المرور 8 أحرف على الأقل.",
};
export const signInMessage = (error) => {
  if (/^google[A-Z]/.test(error?.type || "")) return t("ar", error.type);
  // Appwrite refuses the Google start when the provider is off in the console.
  if (/provider|oauth/i.test(error?.type || "")) return t("ar", "googleUnavailable");
  return messages[error?.type] || (error?.message?.includes("Network") ? "لا اتصال بالإنترنت." : "تعذّر الدخول. أعد المحاولة.");
};

// Google's own "G", in its colours (Google's sign-in branding), as on the website.
function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export default function SignIn({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codeUser, setCodeUser] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [google, setGoogle] = useState(false);

  const run = (action) => async () => {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (result?.$id) onSignedIn(result);
    } catch (failure) {
      setError(signInMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const address = email.trim();
  // One tap opens Google's page; a second does nothing until it returns.
  const startGoogle = async () => {
    if (google || busy) return;
    setGoogle(true);
    setError("");
    try {
      const result = await signInWithGoogle();
      if (result?.$id) onSignedIn(result);
    } catch (failure) {
      setError(signInMessage(failure));
    } finally {
      setGoogle(false);
    }
  };

  return (
    <View style={styles.box}>
      <Image source={require("../assets/bakoor-icon.png")} style={styles.icon} accessibilityIgnoresInvertColors />
      <Txt size="display" weight={700} align="center" color={colors.indigo}>بكور</Txt>
      <Txt align="center" color={colors.muted} style={styles.tagline}>يومك مرتّب حول الصلاة</Txt>
      <Field value={email} onChangeText={setEmail} placeholder="البريد" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      {codeUser ? (
        <>
          <Field value={code} onChangeText={setCode} placeholder="الرمز من البريد" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
          <Button label="تأكيد الرمز" onPress={run(() => confirmEmailCode(codeUser, code.trim()))} disabled={busy || code.trim().length < 6} />
          <Button label="رجوع" plain onPress={() => { setCodeUser(null); setCode(""); }} disabled={busy} />
        </>
      ) : (
        <>
          <Field value={password} onChangeText={setPassword} placeholder="كلمة المرور" secureTextEntry autoComplete="password" textContentType="password" />
          <Button label="دخول" onPress={run(() => signIn(address, password))} disabled={busy || !address || !password} />
          <Button label="حساب جديد" plain onPress={run(() => signUp(address, password, address.split("@")[0]))} disabled={busy || !address || password.length < 8} />
          <Button label="أرسل لي رمزاً بالبريد" plain onPress={run(async () => { setCodeUser(await sendEmailCode(address)); })} disabled={busy || !address} />
          <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.line} />
            <Txt size="meta" color={colors.muted}>{t("ar", "or")}</Txt>
            <View style={styles.line} />
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ busy: google, disabled: busy }} onPress={startGoogle} disabled={busy} style={({ pressed }) => [styles.google, pressed && { backgroundColor: "#f8f9fa" }, (google || busy) && { opacity: 0.75 }]}>
            {google ? <ActivityIndicator color="#1f1f1f" /> : <GoogleMark />}
            <Txt weight={600} color="#1f1f1f">{t("ar", google ? "googleLoading" : "googleLogin")}</Txt>
          </Pressable>
          {/* «استكشف يومًا تجريبيًا» (letter Q): the website's demo, on this phone only. */}
          <Button label={t("ar", "exploreDemo")} plain onPress={run(startDemo)} disabled={busy || google} />
        </>
      )}
      {busy && <ActivityIndicator />}
      {!!error && <Txt align="center" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
    </View>
  );
}

function Button({ label, onPress, disabled, plain }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.button, plain && styles.plain, disabled && styles.disabled]}>
      <Txt weight={600} align="center" color={plain ? colors.indigo : colors.dawnInk}>{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 12 },
  icon: { width: 72, height: 72, borderRadius: 18, alignSelf: "center" },
  tagline: { marginBottom: 12 },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center" },
  plain: { backgroundColor: "transparent" },
  disabled: { opacity: 0.45 },
  or: { flexDirection: "row-reverse", alignItems: "center", gap: 12, marginVertical: 4 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  // White in every theme, as Google's sign-in branding asks (the website's .google-button).
  google: { minHeight: 50, borderRadius: 4, borderWidth: 1, borderColor: "#dadce0", backgroundColor: "#ffffff", flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16 },
});
