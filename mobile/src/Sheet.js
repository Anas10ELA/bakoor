import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { t } from "@/lib/i18n";
import { X } from "./icons";
import { colors, radius } from "./theme";
import { Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// A bottom sheet (the website's dialogs on a phone): a small kicker, the
// title, a line under it, the close button, then the content.
export default function Sheet({ kicker = null, title, lead = null, onClose, children, footer = null }) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t(lang(), "gapSheetClose")} />
        <View style={styles.sheet}>
          <View style={styles.grip} />
          <Row style={{ gap: 12, alignItems: "flex-start" }}>
            <View style={[styles.flex, { gap: 4 }]}>
              {kicker && <Txt size="meta" weight={700} color={colors.goldText}>{kicker}</Txt>}
              <Txt size="primary" weight={700}>{title}</Txt>
              {lead && <Txt size="meta" color={colors.muted}>{lead}</Txt>}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t(lang(), "gapSheetClose")} style={styles.close}>
              <X size={18} color={colors.ink} />
            </Pressable>
          </Row>
          <ScrollView style={styles.body} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = styleSheet({
  flex: { flex: 1 },
  scrim: { flex: 1, backgroundColor: "rgba(11,19,43,0.35)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.dialog, borderTopRightRadius: radius.dialog, padding: 20, paddingBottom: 32, gap: 12, maxHeight: "88%" },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline },
  close: { width: 44, height: 44, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  body: { flexGrow: 0 },
});
