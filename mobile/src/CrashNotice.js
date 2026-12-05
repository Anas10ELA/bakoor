import { Component } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { t } from "@/lib/i18n";
import { TriangleAlert } from "./icons";
import { colors, radius } from "./theme";
import { Button, Txt } from "./ui";

// When Bakoor closed on an error, the next launch shows what the phone kept
// (modules/bakoor-crash), once, so it can be photographed and reported.
export function CrashNotice({ text, title = t("ar", "crashTitle"), lead = t("ar", "crashLead"), action = t("ar", "crashContinue"), onDone }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <TriangleAlert size={28} color={colors.coral} />
      <Txt size="primary" weight={700} accessibilityRole="header">{title}</Txt>
      <Txt color={colors.muted}>{lead}</Txt>
      <View style={styles.box}>
        <Txt size="meta" align="left" selectable style={styles.code}>{text}</Txt>
      </View>
      <Button label={action} onPress={onDone} />
    </ScrollView>
  );
}

// A screen that throws while drawing shows its error instead of closing the app.
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const text = `${error?.name || "Error"}: ${error?.message || String(error)}\n${String(error?.stack || "").slice(0, 3000)}`;
    return (
      <CrashNotice
        text={text}
        title={t("ar", "crashScreenTitle")}
        lead={t("ar", "crashScreenLead")}
        action={t("ar", "retry")}
        onDone={() => this.setState({ error: null })}
      />
    );
  }
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 32, gap: 14 },
  box: { borderRadius: radius.control, backgroundColor: colors.coralSoft, padding: 12 },
  code: { writingDirection: "ltr", fontFamily: "monospace", color: colors.ink },
});
