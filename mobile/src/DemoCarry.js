import { useState } from "react";
import { View } from "react-native";
import { carryCount } from "@/lib/demoCarry";
import { localizeTitle, t } from "@/lib/i18n";
import { ArrowDownToLine, Check } from "./icons";
import Sheet from "./Sheet";
import { colors } from "./theme";
import { Button, Txt } from "./ui";
import { lang } from "./lang";

// Once, after signing in on a phone where the demo was tried (letter Q, the
// website's DemoCarrySheet): what was built in it, «انقلها إلى حسابي» or
// «لا، ابدأ من جديد». The demo's own samples are never offered.
export default function DemoCarrySheet({ offer, onCarry, onDecline }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const items = [...offer.habits, ...offer.tasks, ...offer.blocks].map(({ record }) => localizeTitle(record.title, lang()));
  const parts = [
    offer.habits.length && t(lang(), "demoCarryHabits", { count: offer.habits.length }),
    offer.tasks.length && t(lang(), "demoCarryTasks", { count: offer.tasks.length }),
    offer.blocks.length && t(lang(), "demoCarryBlocks", { count: offer.blocks.length }),
  ].filter(Boolean);

  const carry = async () => {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await onCarry(offer);
      setDone(true);
    } catch (issue) {
      setError(t(lang(), /network/i.test(String(issue?.message || "")) ? "demoCarryOffline" : "demoCarryError"));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Sheet
      title={t(lang(), done ? "demoCarryDoneTitle" : "demoCarryTitle")}
      lead={done ? t(lang(), "demoCarryDoneBody", { count: carryCount(offer) }) : t(lang(), "demoCarryLead", { what: parts.join(t(lang(), "listComma")) })}
      onClose={() => { if (!working) onDecline(); }}
      footer={done ? (
        <Button label={t(lang(), "noteDone")} onPress={onDecline} icon={<Check size={18} color={colors.dawnInk} />} />
      ) : (
        <View style={{ gap: 8 }}>
          <Button label={t(lang(), working ? "demoCarryWorking" : error ? "demoCarryRetry" : "demoCarryAccept")} onPress={carry} busy={working} icon={<ArrowDownToLine size={18} color={colors.dawnInk} />} />
          <Button kind="secondary" label={t(lang(), "demoCarryDecline")} onPress={onDecline} disabled={working} />
        </View>
      )}
    >
      {!done && (
        <View style={{ gap: 6 }}>
          {items.slice(0, 6).map((title, index) => (
            <Txt key={`${title}-${index}`} weight={600}>{`• ${title}`}</Txt>
          ))}
          {items.length > 6 && <Txt size="meta" color={colors.muted}>{t(lang(), "demoCarryMore", { count: items.length - 6 })}</Txt>}
        </View>
      )}
      {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
    </Sheet>
  );
}
