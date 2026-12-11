import { t } from "@/lib/i18n";
import { DELETE_REASONS } from "@/lib/taskStates";
import Sheet from "../Sheet";
import { Button } from "../ui";
import { lang } from "../lang";

// After a swipe right (post-beta batch 1): one quick question, three answers
// and a way out. Any answer deletes; closing the sheet keeps the task.
export default function DeleteSheet({ block, onDelete, onClose }) {
  const pick = (reason) => {
    onClose();
    onDelete(block, reason);
  };
  return (
    <Sheet title={t(lang(), "taskDeleteTitle", { title: block.title })} lead={t(lang(), "taskDeleteLead")} onClose={onClose}>
      {DELETE_REASONS.map((reason) => (
        <Button key={reason} kind="secondary" label={t(lang(), `deleteReason_${reason}`)} onPress={() => pick(reason)} />
      ))}
      <Button kind="text" label={t(lang(), "deleteNoReason")} onPress={() => pick(null)} />
    </Sheet>
  );
}
