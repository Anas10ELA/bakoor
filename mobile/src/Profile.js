import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { t } from "@/lib/i18n";
import { AVATARS, NAME_MAX, avatarFor, cleanName, profileInitial } from "@/lib/profile";
import { BookOpen, Check, Coffee, Moon, Mountain, Sprout, Star, Sunrise } from "./icons";
import Sheet from "./Sheet";
import { colors } from "./theme";
import { Button, Field, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// The person's picture in Bakoor (the website's ProfileSheet / Avatar,
// letter O): one of Bakoor's own, in its colours, or the name's first letter.
const ICONS = { Sunrise, Moon, Star, BookOpen, Sprout, Mountain, Coffee };

// The website's CSS gradients ("linear-gradient(160deg, #a 0%, #b 100%)"),
// drawn with react-native-svg (already in the app for the icons).
const stops = (background) => background.match(/#[0-9a-f]{6}/gi) || ["#1c2541", "#0b132b"];

export function Avatar({ avatarKey, name, size = 64, ring = true }) {
  const avatar = avatarFor(avatarKey);
  const [from, to = from] = stops(avatar.background);
  const Icon = avatar.icon ? ICONS[avatar.icon] : null;
  const id = `avatar-${avatar.key}`;
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }, ring && styles.ring]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0.3" y1="0" x2="0.7" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      {/* Its own layer: the web draws the absolute gradient above plain siblings. */}
      <View style={{ zIndex: 1 }}>
        {Icon ? <Icon size={Math.round(size * 0.44)} color={avatar.color} /> : <Txt weight={700} align="center" color={avatar.color} style={{ fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.5) }}>{profileInitial(name)}</Txt>}
      </View>
    </View>
  );
}

// «ملفك»: the name and a picture, saved together.
export function ProfileSheet({ name, avatarKey, onSave, onClose }) {
  const [draft, setDraft] = useState(name || "");
  const [chosen, setChosen] = useState(avatarFor(avatarKey).key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    const clean = cleanName(draft);
    if (!clean) { setError(t(lang(), "profileNameRequired")); return; }
    setBusy(true);
    setError("");
    try {
      await onSave({ display_name: clean, avatar_key: chosen });
      onClose();
    } catch {
      setError(t(lang(), "profileSaveError"));
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t(lang(), "profileSheetTitle")}
      onClose={onClose}
      footer={<Button label={t(lang(), "profileSave")} onPress={save} busy={busy} icon={<Check size={18} color={colors.dawnInk} />} />}
    >
      <View style={{ alignItems: "center", paddingTop: 4 }}>
        <Avatar avatarKey={chosen} name={draft} size={80} />
      </View>
      <View style={{ gap: 6 }}>
        <Txt weight={700}>{t(lang(), "profileNameLabel")}</Txt>
        <Field value={draft} onChangeText={(value) => { setDraft(value); setError(""); }} placeholder={t(lang(), "profileNamePlaceholder")} maxLength={NAME_MAX} autoComplete="name" accessibilityLabel={t(lang(), "profileNameLabel")} />
      </View>
      <View style={{ gap: 8 }}>
        <Txt weight={700}>{t(lang(), "profileAvatarLabel")}</Txt>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "profileAvatarLabel")}>
          {AVATARS.map((avatar) => {
            const on = avatar.key === chosen;
            return (
              <Pressable key={avatar.key} onPress={() => setChosen(avatar.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t(lang(), `avatar_${avatar.key}`)} style={[styles.choice, on && styles.choiceOn]}>
                <Avatar avatarKey={avatar.key} name={draft} size={52} ring={false} />
              </Pressable>
            );
          })}
        </View>
      </View>
      {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
    </Sheet>
  );
}

const styles = styleSheet(() => ({
  ring: { borderWidth: 3, borderColor: "rgba(185,129,31,0.7)", overflow: "hidden" },
  grid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  choice: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  choiceOn: { borderColor: colors.gold },
}));
