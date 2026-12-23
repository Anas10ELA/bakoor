import { useState } from "react";
import { Pressable, View } from "react-native";
import { t } from "@/lib/i18n";
import { ACCOUNT_DELETE_SCREEN, NOTE_CATEGORIES, NOTE_MAX, cleanNote, noteErrorKey, notePayload } from "@/lib/feedbackNote";
import { deleteOrRequest, deletionErrorKey } from "@/lib/accountDeletion";
import { Choices } from "./FingerprintScreen";
import { Bug, Check, Download, Lightbulb, LogOut, MessageSquareText, Send, Trash2, UserRound } from "./icons";
import Sheet from "./Sheet";
import { colors, radius } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";
import { isEnglish, lang, styleSheet } from "./lang";

const KIND_ICONS = { bug: Bug, idea: Lightbulb, other: MessageSquareText };

// «أرسل ملاحظة» (letter R, the website's FeedbackSheet): a kind and a few
// words to Bakoor's operator. In the demo there is no account to send from,
// so it invites the visitor to create one.
export function FeedbackSheet({ isDemo, onSend, onCreateAccount, onClose }) {
  const [category, setCategory] = useState("bug");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const length = Array.from(cleanNote(message)).length;

  const send = async () => {
    if (sending) return;
    const { record, error: problem } = notePayload({ message, category, language: lang(), screen: "settings" });
    if (problem) { setError(t(lang(), problem)); return; }
    setSending(true);
    setError("");
    try {
      await onSend(record);
      setSent(true);
    } catch (issue) {
      setError(t(lang(), noteErrorKey(issue)));
    } finally {
      setSending(false);
    }
  };

  if (isDemo) {
    return (
      <Sheet title={t(lang(), "noteDemoTitle")} lead={t(lang(), "noteDemoBody")} onClose={onClose}
        footer={<Button label={t(lang(), "noteCreateAccount")} onPress={onCreateAccount} icon={<UserRound size={18} color={colors.dawnInk} />} />}
      />
    );
  }
  if (sent) {
    return (
      <Sheet title={t(lang(), "noteSheetTitle")} onClose={onClose} footer={<Button label={t(lang(), "noteDone")} onPress={onClose} />}>
        <Done text={t(lang(), "noteSent")} />
      </Sheet>
    );
  }
  return (
    <Sheet
      title={t(lang(), "noteSheetTitle")}
      onClose={() => { if (!sending) onClose(); }}
      footer={<Button label={t(lang(), sending ? "noteSending" : "noteSend")} onPress={send} busy={sending} icon={<Send size={18} color={colors.dawnInk} style={{ transform: isEnglish() ? [] : [{ scaleX: -1 }] }} />} />}
    >
      <Choices label={t(lang(), "noteKindLabel")} options={NOTE_CATEGORIES} value={category} text={(key) => t(lang(), `noteKind_${key}`)} icons={KIND_ICONS} onChange={setCategory} columns={3} small />
      <View style={{ gap: 6 }}>
        <Txt weight={700}>{t(lang(), "noteMessageLabel")}</Txt>
        <Field
          value={message}
          onChangeText={(text) => { setMessage(text); if (error) setError(""); }}
          placeholder={t(lang(), "noteMessagePlaceholder")}
          multiline
          maxLength={NOTE_MAX}
          accessibilityLabel={t(lang(), "noteMessageLabel")}
          style={styles.message}
        />
        <Num size="meta" color={colors.muted} style={{ alignSelf: isEnglish() ? "flex-end" : "flex-start" }}>{`${length}/${NOTE_MAX}`}</Num>
      </View>
      <Txt size="meta" color={colors.muted}>{t(lang(), "notePrivacy")}</Txt>
      {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
    </Sheet>
  );
}

// «احذف حسابي» (the website's AccountDeleteSheet; Google Play asks for an
// in-app way). Behind «أفهم أن الحذف نهائي», «احذف حسابي الآن» runs the
// delete-account function (src/lib/accountDeletion.js): the account and all
// its data go at once, then the phone signs out. Until that function is
// deployed, the same button sends the old request (deleted by hand within
// 30 days). A copy of the data can be saved first.
export function DeleteAccountSheet({ onDelete, onSend, onExport, onSignOut, onClose }) {
  const [understood, setUnderstood] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null); // "deleted" | "requested"
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState("");

  const send = async () => {
    if (!understood || sending) return;
    setSending(true);
    setError("");
    const request = () => onSend(notePayload({ message: t(lang(), "deleteRequestMessage"), category: "other", language: lang(), screen: ACCOUNT_DELETE_SCREEN }).record);
    try {
      setSent(await deleteOrRequest({ run: onDelete, request }));
    } catch (issue) {
      setError(t(lang(), issue?.code === "UNAVAILABLE" ? noteErrorKey(issue) : deletionErrorKey(issue)));
    } finally {
      setSending(false);
    }
  };

  const download = async () => {
    if (exporting) return;
    setExporting(true);
    setExported("");
    try {
      setExported(await onExport());
    } finally {
      setExporting(false);
    }
  };

  // Once the account is gone there is nothing to go back to: closing signs out.
  if (sent === "deleted") {
    return (
      <Sheet
        title={t(lang(), "deleteDoneTitle")}
        onClose={onSignOut}
        footer={<Button label={t(lang(), "deleteDoneLeave")} onPress={onSignOut} />}
      >
        <Done text={t(lang(), "deleteDoneBody")} />
      </Sheet>
    );
  }
  if (sent) {
    return (
      <Sheet
        title={t(lang(), "deleteSentTitle")}
        onClose={onClose}
        footer={(
          <View style={{ gap: 8 }}>
            <Button label={t(lang(), "deleteSignOut")} onPress={onSignOut} icon={<LogOut size={18} color={colors.dawnInk} />} />
            <Button kind="secondary" label={t(lang(), "noteDone")} onPress={onClose} />
          </View>
        )}
      >
        <Done text={t(lang(), "deleteSentBody")} />
      </Sheet>
    );
  }
  return (
    <Sheet
      title={t(lang(), "deleteTitle")}
      lead={t(lang(), "deleteBody")}
      onClose={() => { if (!sending) onClose(); }}
      footer={<Button label={t(lang(), sending ? "deleteWorking" : "deleteSend")} onPress={send} disabled={!understood} busy={sending} icon={<Trash2 size={18} color={colors.dawnInk} />} />}
    >
      <View style={{ gap: 6 }}>
        <Button kind="secondary" label={t(lang(), exporting ? "exportWorking" : "deleteExportFirst")} onPress={download} busy={exporting} icon={<Download size={17} color={colors.ink} />} />
        {exported ? <Txt size="meta" color={colors.muted} accessibilityLiveRegion="polite">{exported}</Txt> : null}
      </View>
      <Pressable
        onPress={() => setUnderstood((value) => !value)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: understood }}
        style={({ pressed }) => [styles.confirm, pressed && { opacity: 0.85 }]}
      >
        <View style={[styles.box, understood && styles.boxOn]}>{understood && <Check size={16} color={colors.surface} />}</View>
        <Txt weight={600} style={{ flex: 1 }}>{t(lang(), "deleteUnderstood")}</Txt>
      </Pressable>
      {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
    </Sheet>
  );
}

function Done({ text }) {
  return (
    <Row style={{ gap: 10, alignItems: "flex-start" }} accessibilityLiveRegion="polite">
      <View style={styles.doneIcon}><Check size={18} color={colors.green} /></View>
      <Txt weight={600} style={{ flex: 1 }}>{text}</Txt>
    </Row>
  );
}

const styles = styleSheet(() => ({
  message: { minHeight: 120, paddingTop: 12, textAlignVertical: "top" },
  confirm: { minHeight: 48, flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  doneIcon: { width: 32, height: 32, borderRadius: radius.control, backgroundColor: "rgba(46,125,91,0.12)", alignItems: "center", justifyContent: "center" },
}));
