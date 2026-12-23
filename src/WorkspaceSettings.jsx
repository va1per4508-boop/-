import React, { useEffect, useState } from "react";
import { ArrowUp, ArrowDown, Save } from "lucide-react";
import {
  deviceFields,
  normalizeWorkspace,
  optionalRequiredFields,
} from "./workspace";
import { statuses, actions } from "./data";

export default function WorkspaceSettings({
  value,
  version,
  onSave,
  onDirtyChange,
  onSavingChange,
  appearance,
  onReload,
}) {
  const [draft, setDraft] = useState(() => normalizeWorkspace(value));
  const [base, setBase] = useState(() => normalizeWorkspace(value));
  const [baseVersion, setBaseVersion] = useState(version);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  const conflict = version !== baseVersion;
  useEffect(() => {
    if (!dirty && !saving) {
      setDraft(normalizeWorkspace(value));
      setBase(normalizeWorkspace(value));
      setBaseVersion(version);
    }
  }, [value, version, dirty, saving]);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    onSavingChange(saving);
  }, [saving, onSavingChange]);
  function change(update) {
    setDraft((d) => ({ ...d, ...update }));
    setSaved(false);
    setError("");
  }
  function reset() {
    setDraft(normalizeWorkspace(value));
    setBase(normalizeWorkspace(value));
    setBaseVersion(version);
    setError("");
    setSaved(false);
  }
  async function save() {
    if (saving || conflict) return;
    setSaving(true);
    setError("");
    try {
      await onSave(draft, baseVersion);
      setBase(draft);
      setSaved(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function shift(key, delta) {
    const next = [...draft.fieldOrder],
      i = next.indexOf(key),
      j = i + delta;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    change({ fieldOrder: next });
  }
  return (
    <div className="prefs-body workspace-editor">
      <h3>הגדרות בעלים לכל העובדים</h3>
      <p>
        השמות, ההסברים וסדר השדות משותפים. העיצוב המשותף חל על חשבונות שמשתמשים
        בברירת המחדל של החברה.
      </p>
      <div className="workspace-save" aria-live="polite">
        <button
          className="primary"
          disabled={!dirty || saving || conflict}
          onClick={save}
        >
          <Save size={18} />
          {saving ? "שומר…" : "פרסום הגדרות לכל העובדים"}
        </button>
        <button
          className="secondary"
          disabled={!dirty || saving}
          onClick={reset}
        >
          ביטול עריכת בעלים
        </button>
        {saved && !dirty && <span role="status">הגדרות הבעלים נשמרו</span>}
        {error && (
          <div role="alert" className="error">
            {error}
            <button className="secondary" onClick={() => onReload?.()}>
              בדיקת הגרסה השמורה
            </button>
          </div>
        )}
        {conflict && (
          <div role="alert">
            ההגדרות עודכנו במקום אחר. הטיוטה שלך נשמרה כאן.
            <button
              className="secondary"
              onClick={() => {
                reset();
                onReload?.();
              }}
            >
              ביטול וטעינת הגרסה המעודכנת
            </button>
          </div>
        )}
      </div>
      <section className="prefs-section">
        <h3>עיצוב משותף</h3>
        <p>
          הגדירו צבעים וסגנון בלשוניות ההתאמה האישית, שמרו אותם, ואז העתיקו אותם
          לכאן לפרסום לכל העובדים.
        </p>
        <button className="secondary" onClick={() => change({ appearance })}>
          שימוש בעיצוב האישי השמור כעיצוב חברה
        </button>
        <button
          className="secondary"
          disabled={!draft.appearance}
          onClick={() => change({ appearance: null })}
        >
          הסרת עיצוב החברה
        </button>
        <p>
          {draft.appearance
            ? "יש עיצוב חברה מוגדר"
            : "החברה משתמשת בעיצוב ברירת המחדל"}
        </p>
      </section>
      <section className="prefs-section">
        <h3>שדות בכרטיס המכשיר</h3>
        <p>
          אפשר לשנות שם, הסבר וסדר ולהוסיף שדות חובה. זיהוי המכשיר ותנאי המסירה
          והניסיון נשארים מחייבים.
        </p>
        {draft.fieldOrder.map((key, index) => (
          <div className="workspace-field" key={key}>
            <div className="widget-setting">
              <b>{deviceFields[key]}</b>
              <div>
                <button
                  className="secondary"
                  aria-label={"העלאת שדה " + deviceFields[key]}
                  disabled={index === 0}
                  onClick={() => shift(key, -1)}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  className="secondary"
                  aria-label={"הורדת שדה " + deviceFields[key]}
                  disabled={index === draft.fieldOrder.length - 1}
                  onClick={() => shift(key, 1)}
                >
                  <ArrowDown size={18} />
                </button>
              </div>
            </div>
            <div className="prefs-control-grid">
              <label>
                שם מוצג
                <input
                  aria-label={"שם השדה " + deviceFields[key]}
                  maxLength={55}
                  placeholder={deviceFields[key]}
                  value={draft.fieldLabels[key] || ""}
                  onChange={(e) =>
                    change({
                      fieldLabels: {
                        ...draft.fieldLabels,
                        [key]: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <label>
                הסבר קצר
                <input
                  aria-label={"הסבר לשדה " + deviceFields[key]}
                  maxLength={200}
                  value={draft.fieldHelp[key] || ""}
                  onChange={(e) =>
                    change({
                      fieldHelp: { ...draft.fieldHelp, [key]: e.target.value },
                    })
                  }
                />
              </label>
            </div>
            {optionalRequiredFields.includes(key) && (
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={draft.requiredFields.includes(key)}
                  onChange={(e) =>
                    change({
                      requiredFields: e.target.checked
                        ? [...draft.requiredFields, key]
                        : draft.requiredFields.filter((k) => k !== key),
                    })
                  }
                />
                חובה למלא {deviceFields[key]} בשמירה
              </label>
            )}
          </div>
        ))}
      </section>
      {[
        ["statusLabels", "שמות המצבים", statuses],
        ["actionLabels", "שמות הפעולות", actions],
      ].map(([field, title, values]) => (
        <section className="prefs-section" key={field}>
          <h3>{title}</h3>
          <div className="prefs-control-grid">
            {Object.entries(values).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  aria-label={title + " " + label}
                  maxLength={55}
                  placeholder={label}
                  value={draft[field][key] || ""}
                  onChange={(e) =>
                    change({
                      [field]: { ...draft[field], [key]: e.target.value },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
