import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { colors, fonts, radius, type } from "./theme";

// Arabic-first text: Bakoor's font, right-aligned, read right to left.
// Layout rows are written right to left explicitly (row-reverse), so the
// screens read correctly whatever the phone's own language is.
export function Txt({ weight = 400, size = "body", color = colors.ink, align = "right", style, ...props }) {
  return <Text {...props} style={[type[size], { fontFamily: fonts[weight], color, textAlign: align, writingDirection: "rtl" }, style]} />;
}

// Times and numbers keep their own left-to-right order inside Arabic.
export function Num({ style, ...props }) {
  return <Txt {...props} style={[{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }, style]} />;
}

export function Field({ style, ...props }) {
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[{ borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, color: colors.ink, borderRadius: radius.control, paddingHorizontal: 16, minHeight: 48, fontSize: 16, fontFamily: fonts[400], textAlign: "right", writingDirection: "rtl" }, style]}
    />
  );
}

// One primary (gold) action per screen; the rest are outline or text.
export function Button({ label, onPress, disabled, busy, kind = "primary", icon = null, style }) {
  const primary = kind === "primary";
  const outline = kind === "secondary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [{
        minHeight: 48,
        borderRadius: radius.control,
        paddingHorizontal: 20,
        flexDirection: "row-reverse",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? colors.dawnAction : outline ? colors.surface : "transparent",
        borderWidth: outline ? 1 : 0,
        borderColor: colors.hairline,
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      }, style]}
    >
      {busy ? <ActivityIndicator color={primary ? colors.dawnInk : colors.indigo} /> : icon}
      <Txt weight={600} align="center" color={primary ? colors.dawnInk : colors.indigo}>{label}</Txt>
    </Pressable>
  );
}

export const Row = ({ style, ...props }) => <View {...props} style={[{ flexDirection: "row-reverse", alignItems: "center" }, style]} />;
