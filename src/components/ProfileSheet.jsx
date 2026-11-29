import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Coffee, Loader2, Moon, Mountain, Sprout, Star, Sunrise, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { AVATARS, DEFAULT_AVATAR, NAME_MAX, avatarFor, cleanName, profileInitial } from "@/lib/profile";

const ICONS = { Sunrise, Moon, Star, BookOpen, Sprout, Mountain, Coffee };

// One avatar: a Bakoor illustration on its colours, or the name's first letter.
export function Avatar({ avatarKey = DEFAULT_AVATAR, name = "", size = 64, className = "" }) {
  const avatar = avatarFor(avatarKey);
  const Icon = avatar.icon ? ICONS[avatar.icon] : null;
  return (
    <span className={`bakoor-avatar ${className}`} aria-hidden="true" style={{ width: size, height: size, background: avatar.background, color: avatar.color, fontSize: Math.round(size * 0.375) }}>
      {Icon ? <Icon size={Math.round(size * 0.5)} strokeWidth={2} /> : profileInitial(name)}
    </span>
  );
}

// «ملفك»: the name and the avatar, saved to the account. A photo upload can
// join this grid later as one more choice.
export default function ProfileSheet({ language, name, avatarKey, onSave, onClose }) {
  const [draftName, setDraftName] = useState(name);
  const [draftAvatar, setDraftAvatar] = useState(avatarKey || DEFAULT_AVATAR);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const preview = cleanName(draftName) || name;

  const save = async (event) => {
    event.preventDefault();
    const clean = cleanName(draftName);
    if (!clean) { setError(t(language, "profileNameRequired")); input.current?.focus(); return; }
    setSaving(true);
    setError("");
    try {
      await onSave({ display_name: clean, avatar_key: draftAvatar });
      onClose();
    } catch {
      setError(t(language, "profileSaveError"));
      setSaving(false);
    }
  };

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="gap-sheet profile-sheet" role="dialog" aria-modal="true" aria-labelledby="profile-sheet-title" onSubmit={save}>
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <h2 id="profile-sheet-title">{t(language, "profileSheetTitle")}</h2>
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        <div className="profile-sheet-preview">
          <Avatar avatarKey={draftAvatar} name={preview} size={96} />
          <strong>{preview}</strong>
        </div>
        <label className="gap-sheet-field">
          <span>{t(language, "profileNameLabel")}</span>
          <input ref={input} name="display-name" autoComplete="nickname" maxLength={NAME_MAX} value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder={t(language, "profileNamePlaceholder")} />
        </label>
        <fieldset className="profile-avatars">
          <legend>{t(language, "profileAvatarLabel")}</legend>
          {AVATARS.map((avatar) => (
            <button
              type="button"
              key={avatar.key}
              className={draftAvatar === avatar.key ? "active" : ""}
              aria-pressed={draftAvatar === avatar.key}
              aria-label={t(language, `avatar_${avatar.key}`)}
              onClick={() => setDraftAvatar(avatar.key)}
            >
              <Avatar avatarKey={avatar.key} name={preview} size={56} />
              {draftAvatar === avatar.key && <span className="profile-avatar-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>}
            </button>
          ))}
        </fieldset>
        {error && <p className="gap-sheet-error" role="alert">{error}</p>}
        <button type="submit" className="planner-primary" disabled={saving}>
          {saving ? <Loader2 size={18} className="spin" /> : <Check size={18} aria-hidden="true" />}{t(language, "profileSave")}
        </button>
      </form>
    </div>
  );
}
