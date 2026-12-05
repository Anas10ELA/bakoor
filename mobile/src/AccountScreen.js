import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { t } from "@/lib/i18n";
import { prayerMethods } from "@/lib/prayerMethods";
import { prayerRequest } from "@/lib/liveDay";
import { JUMUAH_LEADS, OFFSET_LIMIT, OFFSET_PRAYERS, hasOffsets, normalizeRules } from "@/lib/prayerRules";
import { Check, ChevronDown, LogOut, MapPin, Minus, Plus, RotateCcw, UserRound, X } from "./icons";
import { savePreference } from "./backend";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";

// «حسابي» (the website's SettingsView): the person, then the prayer settings
// the day is built on, each saved to the account (UserPreference) the moment
// it changes, like the website: place, calculation method, Asr school, the
// high-latitude rule, the mosque's minutes, Friday and Ramadan.
export default function AccountScreen({ user, preference, onSaved, onSignOut, bottomInset }) {
  const current = prayerRequest(preference);
  const rules = normalizeRules(preference?.prayer_rules);
  const [editingPlace, setEditingPlace] = useState(false);
  const [city, setCity] = useState(preference?.city || current.city);
  const [country, setCountry] = useState(preference?.country || current.country);
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const method = prayerMethods.find(([id]) => id === current.method);
  const place = [preference?.city || current.city, preference?.country || current.country].filter(Boolean).join("، ") || t("ar", "settingsLocationMissing");
  const name = user.name || preference?.display_name || "صديق بكور";

  // One change, saved at once; a new settings record also needs the name.
  const save = async (changes, done = "حُفظ. يُبنى يومك القادم على هذا.") => {
    setSaving(true);
    setNote(null);
    try {
      const saved = await savePreference(user, preference, preference ? changes : { ...changes, display_name: name, language: "ar" });
      setNote({ text: done });
      onSaved(saved);
      return true;
    } catch {
      setNote({ text: "لم يُحفظ التغيير. تحقق من الاتصال وأعد المحاولة.", error: true });
      return false;
    } finally {
      setSaving(false);
    }
  };
  const saveRules = (next) => save({ prayer_rules: normalizeRules(next) });

  const savePlace = async () => {
    if (!city.trim() || !country.trim()) { setNote({ text: "اكتب المدينة والدولة.", error: true }); return; }
    if (await save({ city: city.trim(), country: country.trim(), location_source: "manual" })) setEditingPlace(false);
  };

  const offsetsHint = hasOffsets(rules)
    ? OFFSET_PRAYERS.filter((key) => rules.offsets[key]).map((key) => `${t("ar", `prayer${key}`)} ${rules.offsets[key] > 0 ? "+" : ""}${rules.offsets[key]}`).join(" · ")
    : t("ar", "offsetsNone");
  const jumuahHint = rules.jumuah.enabled
    ? t("ar", rules.jumuah.lead ? "jumuahHintLead" : "jumuahHintAdhan", { lead: rules.jumuah.lead })
    : t("ar", "jumuahHintOff");
  const latitude = current.latitudeAdjustment === null ? 3 : current.latitudeAdjustment;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { gap: 16 }]}>
          <Row style={{ gap: 16 }}>
            <View style={styles.avatar}>
              <Txt weight={700} align="center" color={colors.dawnAction} style={styles.avatarText}>{name.trim().charAt(0).toUpperCase()}</Txt>
            </View>
            <View style={[styles.flex, { gap: 2 }]}>
              <Txt size="meta" weight={700} color={colors.muted}>أهلاً بك،</Txt>
              <Txt weight={700} style={styles.name} numberOfLines={1}>{name}</Txt>
              <Row style={{ gap: 4 }}>
                <MapPin size={14} color={colors.muted} />
                <Txt size="meta" color={colors.muted} style={styles.flex} numberOfLines={2}>{`${place}${method ? ` · ${method[2]}` : ""}`}</Txt>
              </Row>
            </View>
          </Row>
        </View>

        <Section Icon={MapPin} title={t("ar", "settingsPrayer")}>
          <SettingRow label={t("ar", "settingsLocation")} hint={place} first>
            {editingPlace ? (
              <View style={{ gap: 8 }}>
                <Field value={city} onChangeText={setCity} placeholder="المدينة (بالإنجليزية، مثل Cairo)" autoCapitalize="words" />
                <Field value={country} onChangeText={setCountry} placeholder="الدولة (بالإنجليزية، مثل Egypt)" autoCapitalize="words" />
                <Txt size="meta" color={colors.muted}>تُكتب بالإنجليزية كما في الموقع، لأن خدمة المواقيت تبحث بها.</Txt>
                <Row style={{ gap: 8 }}>
                  <Button label="احفظ" onPress={savePlace} busy={saving} style={styles.flex} />
                  <Button kind="secondary" label="إلغاء" onPress={() => { setEditingPlace(false); setCity(preference?.city || current.city); setCountry(preference?.country || current.country); }} style={styles.flex} />
                </Row>
              </View>
            ) : (
              <Secondary label={t("ar", "settingsEditLocation")} icon={<MapPin size={16} color={colors.ink} />} onPress={() => setEditingPlace(true)} />
            )}
          </SettingRow>

          <SettingRow label={t("ar", "prayerMethodLabel")} hint={method ? method[2] : t("ar", "prayerMethodRequired")}>
            <Secondary label={t("ar", "settingsChange")} onPress={() => setSheet("method")} />
          </SettingRow>

          <SettingRow label={t("ar", "asrSchoolLabel")} hint={t("ar", "asrSchoolHint")}>
            <Select value={t("ar", `asrSchool_${current.asrSchool === 1 ? 1 : 0}`)} label={t("ar", "asrSchoolLabel")} onPress={() => setSheet("asr")} />
          </SettingRow>

          <SettingRow label={t("ar", "latitudeRuleLabel")} hint={t("ar", "latitudeRuleHint")}>
            <Select value={t("ar", latitude === 3 ? "latitudeRule_default" : `latitudeRule_${latitude}`)} label={t("ar", "latitudeRuleLabel")} onPress={() => setSheet("latitude")} />
          </SettingRow>

          <SettingRow label={t("ar", "offsetsLabel")} hint={offsetsHint}>
            <Secondary label={t("ar", "settingsChange")} onPress={() => setSheet("offsets")} />
          </SettingRow>

          <SettingRow label={t("ar", "jumuahLabel")} hint={jumuahHint} inline>
            <Switch checked={rules.jumuah.enabled} label={t("ar", "jumuahLabel")} disabled={saving} onChange={() => saveRules({ ...rules, jumuah: { ...rules.jumuah, enabled: !rules.jumuah.enabled } })} />
          </SettingRow>
          {rules.jumuah.enabled && (
            <SettingRow label={t("ar", "jumuahLeadLabel")}>
              <Select value={rules.jumuah.lead ? t("ar", "jumuahLeadMinutes", { lead: rules.jumuah.lead }) : t("ar", "jumuahLeadAtAdhan")} label={t("ar", "jumuahLeadLabel")} onPress={() => setSheet("jumuah")} />
            </SettingRow>
          )}

          <SettingRow label={t("ar", "ramadanLabel")} hint={t("ar", "ramadanHint")}>
            <Select value={t("ar", rules.ramadan === "off" ? "ramadanOff" : "ramadanAuto")} label={t("ar", "ramadanLabel")} onPress={() => setSheet("ramadan")} />
          </SettingRow>
          {note && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
        </Section>

        <Section Icon={UserRound} title={t("ar", "settingsAccount")}>
          <SettingRow label={t("ar", "settingsSignedInAs")} hint={user.email} first>
            <Secondary label={t("ar", "logout")} icon={<LogOut size={16} color={colors.ink} />} onPress={onSignOut} />
          </SettingRow>
        </Section>
      </ScrollView>

      {sheet === "method" && (
        <ChoiceSheet
          title={t("ar", "prayerMethodLabel")}
          options={prayerMethods.map(([id, , arabic]) => [id, arabic])}
          value={current.method}
          onPick={(id) => save({ calculation_method: id })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "asr" && (
        <ChoiceSheet title={t("ar", "asrSchoolLabel")} options={[[0, t("ar", "asrSchool_0")], [1, t("ar", "asrSchool_1")]]} value={current.asrSchool === 1 ? 1 : 0} onPick={(school) => save({ asr_school: school })} onClose={() => setSheet(null)} />
      )}
      {sheet === "latitude" && (
        <ChoiceSheet
          title={t("ar", "latitudeRuleLabel")}
          options={[[3, t("ar", "latitudeRule_default")], ...[1, 2, 0].map((rule) => [rule, t("ar", `latitudeRule_${rule}`)])]}
          value={latitude}
          onPick={(rule) => save({ latitude_adjustment_method: rule })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "jumuah" && (
        <ChoiceSheet
          title={t("ar", "jumuahLeadLabel")}
          options={JUMUAH_LEADS.map((lead) => [lead, lead ? t("ar", "jumuahLeadMinutes", { lead }) : t("ar", "jumuahLeadAtAdhan")])}
          value={rules.jumuah.lead}
          onPick={(lead) => saveRules({ ...rules, jumuah: { ...rules.jumuah, lead } })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "ramadan" && (
        <ChoiceSheet title={t("ar", "ramadanLabel")} options={[["auto", t("ar", "ramadanAuto")], ["off", t("ar", "ramadanOff")]]} value={rules.ramadan} onPick={(ramadan) => saveRules({ ...rules, ramadan })} onClose={() => setSheet(null)} />
      )}
      {sheet === "offsets" && <OffsetsSheet offsets={rules.offsets} onSave={(offsets) => saveRules({ ...rules, offsets })} onClose={() => setSheet(null)} />}
    </View>
  );
}

function Section({ Icon, title, children }) {
  return (
    <View style={styles.card}>
      <Row style={styles.sectionHead}>
        <View style={styles.sectionIcon}><Icon size={18} color={colors.gold} /></View>
        <Txt weight={700}>{title}</Txt>
      </Row>
      {children}
    </View>
  );
}

// A label with its explanation, and the control under it (or beside it,
// for a switch), as in the website's settings rows.
function SettingRow({ label, hint, children, first = false, inline = false }) {
  return (
    <View style={[styles.row, !first && styles.rowLine, inline && styles.rowInline]}>
      <View style={[{ gap: 2 }, inline && styles.flex]}>
        <Txt weight={700} style={styles.rowLabel}>{label}</Txt>
        {hint ? <Txt color={colors.muted} style={styles.rowHint}>{hint}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

function Secondary({ label, icon = null, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
      {icon}
      <Txt style={styles.controlText}>{label}</Txt>
    </Pressable>
  );
}

// Looks like the website's select; opens the choices in a sheet.
function Select({ value, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={({ pressed }) => [styles.select, pressed && styles.pressed]}>
      <Txt style={[styles.controlText, styles.flex]} numberOfLines={1}>{value}</Txt>
      <ChevronDown size={18} color={colors.muted} />
    </Pressable>
  );
}

function Switch({ checked, label, onChange, disabled }) {
  return (
    <Pressable onPress={onChange} disabled={disabled} accessibilityRole="switch" accessibilityState={{ checked, disabled }} accessibilityLabel={label} hitSlop={8} style={[styles.switch, checked && styles.switchOn]}>
      <View style={styles.knob} />
    </Pressable>
  );
}

function Sheet({ title, lead = null, onClose, children }) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t("ar", "gapSheetClose")} />
      <View style={styles.sheet}>
        <View style={styles.grip} />
        <Row style={{ gap: 12, alignItems: "flex-start" }}>
          <View style={[styles.flex, { gap: 4 }]}>
            <Txt size="primary" weight={700}>{title}</Txt>
            {lead && <Txt size="meta" color={colors.muted}>{lead}</Txt>}
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("ar", "gapSheetClose")} style={styles.close}>
            <X size={18} color={colors.ink} />
          </Pressable>
        </Row>
        {children}
      </View>
    </Modal>
  );
}

function ChoiceSheet({ title, options, value, onPick, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ScrollView style={{ maxHeight: 440 }}>
        {options.map(([key, text]) => {
          const on = key === value;
          return (
            <Pressable key={String(key)} onPress={() => { onClose(); if (!on) onPick(key); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
              <Txt style={styles.flex} weight={on ? 700 : 400} color={on ? colors.indigo : colors.ink}>{text}</Txt>
              {on && <Check size={18} color={colors.indigo} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

// «مواقيت مسجدك»: minutes added to or taken from each adhan (±30), saved
// once, on «تم» (the website's PrayerOffsetsSheet).
function OffsetsSheet({ offsets, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...offsets }));
  const step = (key, by) => setDraft((value) => ({ ...value, [key]: Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, (value[key] || 0) + by)) }));
  return (
    <Sheet title={t("ar", "offsetsTitle")} lead={t("ar", "offsetsLead")} onClose={onClose}>
      {OFFSET_PRAYERS.map((key) => {
        const value = draft[key] || 0;
        const prayer = t("ar", `prayer${key}`);
        return (
          <Row key={key} style={styles.offsetRow}>
            <Txt weight={700} style={styles.flex}>{prayer}</Txt>
            <View style={styles.offsetStepper} accessibilityLabel={prayer}>
              <StepButton icon={<Minus size={18} color={colors.ink} />} label={t("ar", "offsetEarlier", { prayer })} disabled={value <= -OFFSET_LIMIT} onPress={() => step(key, -1)} />
              <Txt align="center" style={styles.offsetValue} accessibilityLiveRegion="polite">
                <Num weight={700}>{value > 0 ? `+${value}` : String(value)}</Num>{` ${t("ar", "offsetUnit")}`}
              </Txt>
              <StepButton icon={<Plus size={18} color={colors.ink} />} label={t("ar", "offsetLater", { prayer })} disabled={value >= OFFSET_LIMIT} onPress={() => step(key, 1)} />
            </View>
          </Row>
        );
      })}
      <Button kind="text" label={t("ar", "offsetsReset")} icon={<RotateCcw size={15} color={colors.indigo} />} onPress={() => setDraft(Object.fromEntries(OFFSET_PRAYERS.map((key) => [key, 0])))} />
      <Button label={t("ar", "noteDone")} icon={<Check size={18} color={colors.dawnInk} />} onPress={() => { onSave(draft); onClose(); }} />
    </Sheet>
  );
}

function StepButton({ icon, label, disabled, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.stepButton, disabled && { opacity: 0.4 }]}>
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, ...shadow },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.dawnInk, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "rgba(185,129,31,0.7)" },
  avatarText: { fontSize: 24, lineHeight: 30 },
  name: { fontSize: 24, lineHeight: 32 },
  sectionHead: { gap: 10, marginBottom: 4 },
  sectionIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.goldSoft, alignItems: "center", justifyContent: "center" },
  row: { paddingVertical: 12, gap: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  rowInline: { flexDirection: "row-reverse", alignItems: "center" },
  rowLabel: { fontSize: 15, lineHeight: 23 },
  rowHint: { fontSize: 13, lineHeight: 20 },
  controlText: { fontSize: 14, lineHeight: 22 },
  secondary: { minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  select: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  pressed: { opacity: 0.7 },
  switch: { width: 50, height: 30, borderRadius: 15, backgroundColor: colors.hairline, padding: 3, alignItems: "flex-end", justifyContent: "center" },
  switchOn: { backgroundColor: colors.indigo, alignItems: "flex-start" },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface },
  scrim: { flex: 1, backgroundColor: "rgba(11,19,43,0.35)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.dialog, borderTopRightRadius: radius.dialog, padding: 20, paddingBottom: 32, gap: 12 },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline },
  close: { width: 44, height: 44, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  option: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, borderRadius: radius.control, gap: 8 },
  optionOn: { backgroundColor: colors.indigoSoft },
  offsetRow: { gap: 12, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  offsetStepper: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  offsetValue: { minWidth: 64 },
  stepButton: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
});
