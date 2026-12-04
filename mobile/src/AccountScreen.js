import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Check, LogOut, MapPin } from "./icons";
import { prayerMethods } from "@/lib/prayerMethods";
import { prayerRequest } from "@/lib/liveDay";
import { savePreference } from "./backend";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Row, Txt } from "./ui";

// «حسابي»: who is signed in, then the prayer settings the day is built on
// (city, country, calculation method; UserPreference, like the website).
export default function AccountScreen({ user, preference, onSaved, onSignOut, bottomInset }) {
  const current = prayerRequest(preference);
  const [city, setCity] = useState(preference?.city || current.city);
  const [country, setCountry] = useState(preference?.country || current.country);
  const [method, setMethod] = useState(current.method);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const changed = city.trim() !== current.city || country.trim() !== current.country || method !== current.method || !preference;
  const methodName = prayerMethods.find(([id]) => id === method)?.[2] || "";

  const save = async () => {
    if (!city.trim() || !country.trim()) { setNote({ text: "اكتب المدينة والدولة.", error: true }); return; }
    setSaving(true);
    setNote(null);
    try {
      const changes = { city: city.trim(), country: country.trim(), calculation_method: method, location_source: "manual" };
      // A new settings record needs the name (UserPreference.display_name).
      const saved = await savePreference(user, preference, preference ? changes : { ...changes, display_name: user.name || user.email.split("@")[0], language: "ar" });
      setNote({ text: "حُفظت. يُبنى يومك على هذه المواقيت." });
      onSaved(saved);
    } catch {
      setNote({ text: "لم تُحفظ الإعدادات. تحقق من الاتصال وأعد المحاولة.", error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.card, styles.profile]}>
        <View style={styles.avatar}>
          <Txt size="title" weight={700} align="center" color={colors.dawnInk}>{(user.name || user.email || "؟").trim().charAt(0).toUpperCase()}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt size="meta" color={colors.goldText}>مرحباً بك،</Txt>
          <Txt size="primary" weight={700} numberOfLines={1}>{user.name || "صديق بكور"}</Txt>
          <Txt size="meta" color={colors.muted} numberOfLines={1}>{user.email}</Txt>
        </View>
      </View>

      <Txt weight={700} color={colors.indigo}>الصلاة</Txt>
      <View style={[styles.card, { gap: 12 }]}>
        <Row style={{ gap: 8 }}>
          <MapPin size={18} color={colors.gold} />
          <Txt weight={600}>مدينتك</Txt>
        </Row>
        <Field value={city} onChangeText={setCity} placeholder="المدينة (بالإنجليزية، مثل Cairo)" autoCapitalize="words" />
        <Field value={country} onChangeText={setCountry} placeholder="الدولة (بالإنجليزية، مثل Egypt)" autoCapitalize="words" />
        <Txt size="meta" color={colors.muted}>تُكتب بالإنجليزية كما في الموقع، لأن خدمة المواقيت تبحث بها.</Txt>

        <Pressable onPress={() => setChoosing((open) => !open)} accessibilityRole="button" accessibilityState={{ expanded: choosing }} style={styles.methodRow}>
          <View style={{ flex: 1 }}>
            <Txt weight={600}>طريقة الحساب</Txt>
            <Txt size="meta" color={colors.muted}>{methodName}</Txt>
          </View>
          <Txt weight={600} color={colors.indigo}>{choosing ? "إغلاق" : "تغيير"}</Txt>
        </Pressable>
        {choosing && prayerMethods.map(([id, , arabic]) => {
          const on = id === method;
          return (
            <Pressable key={id} onPress={() => { setMethod(id); setChoosing(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
              <Txt style={{ flex: 1 }} weight={on ? 600 : 400} color={on ? colors.indigo : colors.ink}>{arabic}</Txt>
              {on && <Check size={18} color={colors.indigo} />}
            </Pressable>
          );
        })}

        <Button label="احفظ" onPress={save} busy={saving} disabled={!changed} />
        {note && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
      </View>

      <Txt weight={700} color={colors.indigo}>الحساب</Txt>
      <View style={styles.card}>
        <Button kind="text" label="تسجيل الخروج" onPress={onSignOut} icon={<LogOut size={18} color={colors.indigo} />} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, ...shadow },
  profile: { flexDirection: "row-reverse", alignItems: "center", gap: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center" },
  methodRow: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, paddingTop: 8 },
  option: { minHeight: 48, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, borderRadius: radius.control, gap: 8 },
  optionOn: { backgroundColor: colors.indigoSoft },
});
