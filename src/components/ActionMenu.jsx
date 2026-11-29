import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

// A "…" button with a short menu of secondary actions (Structured / Things 3
// keep these out of the main view). Closes on a pick, Escape (focus returns
// to the button) or a tap outside; arrow keys, Home and End move between
// items. `items`: [{ key, icon: Component, label, onSelect }]; `note`: an
// optional line of information under the items.
export default function ActionMenu({ label, items, note = null, className = "" }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const toggle = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); return; }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const entries = [...(root.current?.querySelectorAll('[role="menuitem"]') || [])];
      if (!entries.length) return;
      event.preventDefault();
      const index = entries.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? entries.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
      entries[next].focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    root.current?.querySelector('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const pick = (action) => () => { setOpen(false); action(); };
  return (
    <div className={`action-menu ${className}`} ref={root}>
      <button ref={toggle} type="button" className="planner-icon-button action-menu-toggle" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
      {open && (
        <div className="action-menu-list" role="menu" aria-label={label}>
          {items.map(({ key, icon: Icon, label: text, onSelect }) => (
            <button key={key} type="button" role="menuitem" onClick={pick(onSelect)}>{Icon && <Icon size={17} aria-hidden="true" />}{text}</button>
          ))}
          {note}
        </div>
      )}
    </div>
  );
}
