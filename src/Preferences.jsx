import React, { useState, useEffect, useRef } from "react";
import {
  Palette,
  SlidersHorizontal,
  LayoutDashboard,
  Check,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Settings,
  Package,
  Users,
  Building2,
  FileUp,
  Search,
  Pencil,
  Eye,
  Save,
  Columns3,
  ChevronLeft,
} from "lucide-react";
import {
  themes,
  widgets,
  columns,
  legacyColumns,
  defaultPrefs,
  normalizePrefs,
  preferenceStyle,
} from "./preferences";
import WorkspaceSettings from "./WorkspaceSettings";
const DEFAULT_NAV = {
  overview: "תמונת מצב",
  inventory: "כל המכשירים",
  receive: "קליטת מלאי",
  team: "מלאי עובדים",
  companies: "חברות",
  returns: "החזרות ותיקונים",
  history: "יומן תנועות",
  import: "ייבוא מגיליון",
  legacy: "רשומות מהגיליון",
  settings: "ניהול ועריכה",
};
export default function Preferences({
  value,
  version,
  workspace,
  workspaceVersion,
  onSaveWorkspace,
  onSavingChange,
  onReload,
  onSave,
  admin,
  onNavigate,
  connected,
  onDirtyChange,
}) {
  const [draft, setDraft] = useState(() => normalizePrefs(value)),
    [tab, setTab] = useState("look"),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [base, setBase] = useState(() => normalizePrefs(value)),
    [baseVersion, setBaseVersion] = useState(version);
  const [workspaceDirty, setWorkspaceDirty] = useState(false),
    [workspaceSaving, setWorkspaceSaving] = useState(false);
  const saveLock = useRef(false);
  const p = normalizePrefs(draft);
  const dirty = JSON.stringify(p) !== JSON.stringify(base);
  const conflict =
    version !== baseVersion ||
    (dirty && JSON.stringify(normalizePrefs(value)) !== JSON.stringify(base));
  const allDirty = dirty || workspaceDirty,
    allSaving = saving || workspaceSaving;
  useEffect(() => {
    if (!dirty && !saving) {
      setDraft(normalizePrefs(value));
      setBase(normalizePrefs(value));
      setBaseVersion(version);
    }
  }, [value, version, dirty, saving]);
  useEffect(() => {
    onSavingChange?.(allSaving);
  }, [allSaving, onSavingChange]);
  useEffect(() => {
    onDirtyChange?.(allDirty);
    if (!allDirty && !allSaving) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [allDirty, allSaving, onDirtyChange]);
  const change = (updates) => {
    setDraft((prev) => ({ ...prev, ...updates }));
    setSaved(false);
    setError("");
  };
  const toggle = (field, id) =>
    change({
      [field]: draft[field].includes(id)
        ? draft[field].filter((x) => x !== id)
        : [...draft[field], id],
    });
  function shift(id, delta) {
    const order = [...p.widgetOrder],
      i = order.indexOf(id),
      j = i + delta;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    change({ widgetOrder: order });
  }
  async function save() {
    if (saveLock.current || conflict) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(p, baseVersion);
      setDraft(p);
      setBase(p);
      setSaved(true);
    } catch (e) {
      setError(e.message || "השמירה נכשלה. אפשר לנסות שוב.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }
  const tabs = [
    ["look", "צבעים וסגנון", Palette],
    ["dashboard", "דשבורד ותצוגה", LayoutDashboard],
    ["labels", "שם וכותרות", Pencil],
    ["data", "ניהול נתונים", Settings],
    ...(admin ? [["workspace", "הגדרות בעלים", Settings]] : []),
  ];
  return (
    <div className="prefs-layout">
      <section className="prefs-top panel">
        <div className="prefs-title">
          <span className="prefs-icon">
            <SlidersHorizontal size={26} />
          </span>
          <div>
            <h2>סביבת העבודה שלך, בדרך שלך</h2>
            <p>בחרו איך המערכת נראית ומה מופיע בה. אפשר לערוך שוב בכל עת.</p>
          </div>
        </div>
        <div className="prefs-status">
          <span className={allDirty ? "pending" : "ready"}>
            {allDirty ? "יש שינויים שטרם נשמרו" : "ההגדרות מעודכנות"}
          </span>
          <button
            className="secondary"
            onClick={() => {
              setDraft(normalizePrefs(value));
              setBase(normalizePrefs(value));
              setBaseVersion(version);
              setError("");
              setSaved(false);
            }}
            disabled={!dirty || allSaving}
          >
            ביטול שינויים
          </button>
          <button
            className="primary"
            onClick={save}
            disabled={!dirty || allSaving || conflict}
          >
            <Save size={18} />
            {saving ? "שומר…" : "שמירת הגדרות"}
          </button>
        </div>
        <div className="prefs-live-feedback">
          {error && (
            <div className="error" role="alert">
              {error}
              <button
                className="secondary"
                disabled={allSaving}
                onClick={() => onReload?.()}
              >
                בדיקת הגרסה השמורה
              </button>
            </div>
          )}
          {saved && !dirty && (
            <div className="success" role="status">
              <Check size={18} /> ההגדרות נשמרו בהצלחה
            </div>
          )}
          {conflict && (
            <div role="alert">
              ההגדרות השתנו במקום אחר. הטיוטה שלך נשמרה כאן.
              <button
                className="secondary"
                disabled={allSaving}
                onClick={() => {
                  setDraft(normalizePrefs(value));
                  setBase(normalizePrefs(value));
                  setBaseVersion(version);
                  setError("");
                  onReload?.();
                }}
              >
                ביטול וטעינת הגרסה המעודכנת
              </button>
            </div>
          )}
        </div>
      </section>
      <fieldset
        disabled={allSaving}
        className="panel prefs-editor"
        aria-busy={allSaving}
      >
        <div className="prefs-tabs" role="group" aria-label="אפשרויות התאמה">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={tab === id ? "active" : ""}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
        {tab === "look" && (
          <div className="prefs-body">
            <div className="prefs-section">
              <h3>ערכת צבעים</h3>
              <p>בחירה אחת משנה את הצבע הראשי, התפריט והרקע של המערכת.</p>
              <div className="theme-grid">
                {Object.entries(themes).map(([id, t]) => (
                  <button
                    key={id}
                    className="theme-choice"
                    aria-pressed={draft.theme === id}
                    onClick={() =>
                      change({
                        theme: id,
                        primary: t.primary,
                        sidebar: t.sidebar,
                        background: t.background,
                      })
                    }
                  >
                    <span className="theme-swatches">
                      <i style={{ background: t.sidebar }} />
                      <i style={{ background: t.primary }} />
                      <i style={{ background: t.background }} />
                    </span>
                    <span>{t.label}</span>
                    {draft.theme === id && <Check size={17} />}
                  </button>
                ))}
              </div>
            </div>
            <div className="prefs-section">
              <h3>בחירה ידנית של צבעים</h3>
              <p>
                לחצו על הריבוע כדי לבחור גוון משלכם. צבע הטקסט יותאם אוטומטית
                לקריאות.
              </p>
              <div className="color-grid">
                {[
                  ["primary", "צבע ראשי"],
                  ["sidebar", "צבע תפריט"],
                  ["background", "צבע רקע"],
                ].map(([key, label]) => (
                  <label key={key} className="color-control">
                    <span>
                      {label}
                      <small dir="ltr">{p[key]}</small>
                    </span>
                    <input
                      type="color"
                      aria-label={label}
                      value={p[key]}
                      onChange={(e) =>
                        change({ theme: "custom", [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
            <div className="prefs-section">
              <h3>נוחות תצוגה</h3>
              <div className="prefs-control-grid">
                <label>
                  צפיפות רשימות
                  <select
                    value={draft.density}
                    onChange={(e) => change({ density: e.target.value })}
                  >
                    <option value="comfortable">מרווח ונוח</option>
                    <option value="compact">קומפקטי</option>
                  </select>
                </label>
                <label>
                  גודל טקסט
                  <select
                    value={draft.fontScale}
                    onChange={(e) => change({ fontScale: e.target.value })}
                  >
                    <option value="normal">רגיל</option>
                    <option value="large">גדול</option>
                  </select>
                </label>
                <label>
                  סגנון פינות
                  <select
                    value={draft.corners}
                    onChange={(e) => change({ corners: e.target.value })}
                  >
                    <option value="rounded">מעוגל</option>
                    <option value="square">מרובע</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        )}
        {tab === "dashboard" && (
          <div className="prefs-body">
            <div className="prefs-section">
              <h3>סדר ואזורי הדשבורד</h3>
              <p>
                הסתירו רכיב או הזיזו אותו מעלה ומטה. הנתונים עצמם יישארו זמינים
                במסכים האחרים.
              </p>
              {p.widgetOrder.map((id, i) => (
                <div className="widget-setting" key={id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!p.hiddenWidgets.includes(id)}
                      disabled={
                        !p.hiddenWidgets.includes(id) &&
                        p.hiddenWidgets.length === widgets.length - 1
                      }
                      onChange={() => toggle("hiddenWidgets", id)}
                    />
                    {widgets.find((w) => w[0] === id)[1]}
                  </label>
                  <div>
                    <button
                      aria-label={
                        "הזזה למעלה " + widgets.find((w) => w[0] === id)[1]
                      }
                      className="secondary"
                      disabled={i === 0}
                      onClick={() => shift(id, -1)}
                    >
                      <ArrowUp size={17} />
                    </button>
                    <button
                      aria-label={
                        "הזזה למטה " + widgets.find((w) => w[0] === id)[1]
                      }
                      className="secondary"
                      disabled={i === p.widgetOrder.length - 1}
                      onClick={() => shift(id, 1)}
                    >
                      <ArrowDown size={17} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="prefs-section">
              <h3>רשימת מכשירים</h3>
              <label className="prefs-field">
                מסך מלאי ברירת מחדל
                <select
                  value={draft.defaultInventory}
                  onChange={(e) => change({ defaultInventory: e.target.value })}
                >
                  <option value="auto">אוטומטי לפי הנתונים</option>
                  <option value="serial">לפי מספר סידורי</option>
                  <option value="sheet">רשומות מהגיליון</option>
                </select>
              </label>
              <p>מספר סידורי, מצב ופתיחת הכרטיס תמיד נשארים מוצגים.</p>
              <div className="check-grid">
                {columns.map(([id, label]) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={!p.hiddenColumns.includes(id)}
                      onChange={() => toggle("hiddenColumns", id)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <h3>עמודות ברשומות הגיליון</h3>
              <div className="check-grid">
                {legacyColumns.map(([id, label]) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={!p.hiddenLegacyColumns.includes(id)}
                      onChange={() => toggle("hiddenLegacyColumns", id)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
        {tab === "labels" && (
          <div className="prefs-body">
            <div className="prefs-section">
              <h3>זהות סביבת העבודה</h3>
              <div className="prefs-control-grid">
                <label>
                  שם המערכת
                  <input
                    maxLength={30}
                    value={draft.brand}
                    onChange={(e) => change({ brand: e.target.value })}
                  />
                </label>
                <label>
                  כותרת משנה
                  <input
                    maxLength={55}
                    value={draft.subtitle}
                    onChange={(e) => change({ subtitle: e.target.value })}
                  />
                </label>
                <label>
                  שם סביבת העבודה
                  <input
                    maxLength={55}
                    value={draft.workspace}
                    onChange={(e) => change({ workspace: e.target.value })}
                  />
                </label>
              </div>
            </div>
            <div className="prefs-section">
              <h3>שמות המסכים בתפריט</h3>
              <p>השמות ישתנו בתפריט ובכותרת המסך, בלי לשנות את הפעולות שלו.</p>
              <div className="prefs-control-grid">
                {Object.entries(DEFAULT_NAV)
                  .filter(
                    ([id]) =>
                      admin ||
                      !["receive", "companies", "settings", "import"].includes(
                        id,
                      ),
                  )
                  .map(([id, label]) => (
                    <label key={id}>
                      {label}
                      <input
                        aria-label={"שם מסך " + label}
                        maxLength={35}
                        placeholder={label}
                        value={draft.navLabels[id] || ""}
                        onChange={(e) =>
                          change({
                            navLabels: {
                              ...draft.navLabels,
                              [id]: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
              </div>
            </div>
          </div>
        )}
        {tab === "data" && (
          <div className="prefs-body">
            <div className="prefs-section">
              <h3>ניהול ועריכת נתונים</h3>
              <p>
                לא משנים נתונים בטעות דרך עיצוב. יש מסך עריכה ייעודי לכל סוג
                מידע.
              </p>
              <div className="backoffice-grid">
                {[
                  [
                    Package,
                    "מכשירים",
                    "פרטי מכשיר, דגם, צבע, שיוך והיסטוריה",
                    "inventory",
                  ],
                  [
                    FileUp,
                    "רשומות מהגיליון",
                    "פרטי הזמנות, כמויות, מחירים וסטטוס מסירה",
                    "legacy",
                  ],
                  [
                    Users,
                    "מלאי עובדים",
                    "בדיקת המכשירים המשויכים לעובדים",
                    "team",
                  ],
                  ...(admin
                    ? [
                        [
                          Settings,
                          "דגמים ורשימות",
                          "עריכת דגמים, חברות, עובדים, צבעי מכשירים ושדות נוספים",
                          "settings",
                        ],
                        [
                          Building2,
                          "חברות",
                          "מעקב וחלוקת מלאי בין החברות",
                          "companies",
                        ],
                        [
                          FileUp,
                          "ייבוא נתונים",
                          "קליטת קבצים עם בדיקה לפני שמירה",
                          "import",
                        ],
                      ]
                    : []),
                ].map(([Icon, title, desc, id]) => (
                  <button
                    key={id}
                    className="backoffice-link"
                    onClick={() => onNavigate(id)}
                  >
                    <span className="prefs-icon">
                      <Icon size={22} />
                    </span>
                    <span>
                      <b>{title}</b>
                      <small>{desc}</small>
                    </span>
                    <ChevronLeft size={17} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="prefs-footer">
          <button
            className="secondary"
            onClick={() => change(normalizePrefs(defaultPrefs))}
          >
            <RotateCcw size={17} /> שחזור ברירת מחדל
          </button>
          <small>שחזור העיצוב לא מוחק מכשירים או רשומות.</small>
          {connected && (
            <button
              className="secondary"
              disabled={allSaving || allDirty}
              onClick={async () => {
                setSaving(true);
                setSaved(false);
                setError("");
                try {
                  await onSave(null, baseVersion);
                  setSaved(true);
                } catch (e) {
                  setError(e.message);
                } finally {
                  setSaving(false);
                }
              }}
            >
              שימוש קבוע בעיצוב החברה
            </button>
          )}
        </div>
        {admin && (
          <div hidden={tab !== "workspace"}>
            <WorkspaceSettings
              value={workspace}
              version={workspaceVersion}
              onSave={onSaveWorkspace}
              onDirtyChange={setWorkspaceDirty}
              onSavingChange={setWorkspaceSaving}
              appearance={normalizePrefs(value)}
              onReload={onReload}
            />
          </div>
        )}
      </fieldset>
      <aside className="panel prefs-preview">
        <div className="panel-head">
          <div>
            <h2>תצוגה מקדימה</h2>
            <p>הצבעים והסגנון מתעדכנים כאן בזמן אמת</p>
          </div>
          <Eye size={22} />
        </div>
        <div dir="rtl" className="mini-app" style={preferenceStyle(p)}>
          <div className="mini-sidebar">
            <span>{p.brand}</span>
            <small>{p.subtitle}</small>
            {["overview", "inventory", "team", "returns"].map((id) => (
              <span key={id} className={id === "overview" ? "sel" : ""}>
                {p.navLabels[id] || DEFAULT_NAV[id]}
              </span>
            ))}
          </div>
          <div className="mini-content">
            <div className="mini-top">
              <b>{p.navLabels.overview || "תמונת מצב"}</b>
            </div>
            <div className="mini-search">
              <Search size={14} /> חיפוש מכשיר
            </div>
            {p.widgetOrder
              .filter((id) => !p.hiddenWidgets.includes(id))
              .map((id) =>
                id === "metrics" ? (
                  <div className="mini-stats" key={id}>
                    <div>
                      <b>36</b>
                      <small>סה״כ מכשירים</small>
                    </div>
                    <div>
                      <b>15</b>
                      <small>במחסן</small>
                    </div>
                  </div>
                ) : (
                  <div className="mini-row" key={id}>
                    {widgets.find((w) => w[0] === id)[1]}
                  </div>
                ),
              )}
            <div className="mini-button">
              <Check size={14} /> פעולה ראשית
            </div>
          </div>
        </div>
        <div className="prefs-preview-note">
          <Check size={18} />
          <p>
            {connected
              ? "העדפות התצוגה נשמרות בחשבון האישי שלך. הן אינן משנות את נתוני המלאי המשותפים."
              : "בגרסת ההדגמה ההעדפות נשמרות בדפדפן הזה. אין נתוני אמת."}
          </p>
        </div>
      </aside>
    </div>
  );
}
