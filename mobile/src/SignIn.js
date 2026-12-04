import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { confirmEmailCode, sendEmailCode, signIn, signUp } from "./backend";
import { colors } from "./theme";

// M1 sign-in: email and password, a new account, or a code by email.
// Google comes once its keys are added in Appwrite (docs/native-app-plan.md §2.2).
const messages = {
  user_invalid_credentials: "البريد أو كلمة المرور غير صحيحة.",
  user_already_exists: "لهذا البريد حساب. ادخل بكلمة المرور أو برمز البريد.",
  user_invalid_token: "الرمز غير صحيح أو انتهت صلاحيته.",
  general_rate_limit_exceeded: "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.",
  general_argument_invalid: "تحقق من البريد، وكلمة المرور 8 أحرف على الأقل.",
};
export const signInMessage = (error) => messages[error?.type] || (error?.message?.includes("Network") ? "لا اتصال بالإنترنت." : "تعذّر الدخول. أعد المحاولة.");

export default function SignIn({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codeUser, setCodeUser] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  return (
    <View style={styles.box}>
      <Text style={styles.title}>بكور</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="البريد" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      {codeUser ? (
        <>
          <TextInput style={styles.input} value={code} onChangeText={setCode} placeholder="الرمز من البريد" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
          <Button label="تأكيد الرمز" onPress={run(() => confirmEmailCode(codeUser, code.trim()))} disabled={busy || code.trim().length < 6} />
          <Button label="رجوع" plain onPress={() => { setCodeUser(null); setCode(""); }} disabled={busy} />
        </>
      ) : (
        <>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="كلمة المرور" secureTextEntry autoComplete="password" textContentType="password" />
          <Button label="دخول" onPress={run(() => signIn(address, password))} disabled={busy || !address || !password} />
          <Button label="حساب جديد" plain onPress={run(() => signUp(address, password, address.split("@")[0]))} disabled={busy || !address || password.length < 8} />
          <Button label="أرسل لي رمزاً بالبريد" plain onPress={run(async () => { setCodeUser(await sendEmailCode(address)); })} disabled={busy || !address} />
        </>
      )}
      {busy && <ActivityIndicator />}
      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

function Button({ label, onPress, disabled, plain }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.button, plain && styles.plain, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, plain && styles.plainText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 12 },
  title: { fontSize: 32, fontWeight: "700", textAlign: "center", marginBottom: 12, color: colors.indigo },
  input: { borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, color: colors.ink, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, textAlign: "right", writingDirection: "rtl" },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center" },
  plain: { backgroundColor: "transparent" },
  disabled: { opacity: 0.45 },
  buttonText: { color: colors.dawnInk, fontSize: 16, fontWeight: "600" },
  plainText: { color: colors.indigo },
  error: { color: colors.coral, textAlign: "center" },
});
