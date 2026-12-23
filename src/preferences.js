export const themes = {
  ocean: {
    label: "כחול מקצועי",
    primary: "#265dcc",
    sidebar: "#142541",
    background: "#f3f6fb",
  },
  teal: {
    label: "ירוק רגוע",
    primary: "#08796c",
    sidebar: "#122b3c",
    background: "#f4f6fa",
  },
  plum: {
    label: "סגול אלגנטי",
    primary: "#6949a7",
    sidebar: "#30264b",
    background: "#f6f3fb",
  },
  graphite: {
    label: "גרפיט",
    primary: "#3d5165",
    sidebar: "#202b35",
    background: "#f2f4f7",
  },
  sand: {
    label: "חול חמים",
    primary: "#925922",
    sidebar: "#3c3027",
    background: "#faf7f1",
  },
};
export const widgets = [
  ["quick", "חיפוש וגישה מהירה"],
  ["metrics", "מדדי מלאי"],
  ["distribution", "מלאי לפי חברה ופעולות לביצוע"],
  ["devices", "מבט על המכשירים"],
  ["recent", "תנועות אחרונות"],
];
export const columns = [
  ["company", "חברה"],
  ["employee", "עובד אחראי"],
  ["client", "לקוח"],
];
export const legacyColumns = [
  ["payment", "תשלום"],
  ["price", "מחיר בגיליון"],
  ["employee", "עובד"],
  ["source", "פרטי מקור"],
];
export const defaultPrefs = {
  version: 1,
  theme: "ocean",
  ...themes.ocean,
  brand: "מלאי",
  subtitle: "ניהול מכשירי שמיעה",
  workspace: "קבוצת חברות השמיעה",
  density: "comfortable",
  fontScale: "normal",
  corners: "rounded",
  defaultInventory: "auto",
  navLabels: {},
  widgetOrder: widgets.map((w) => w[0]),
  hiddenWidgets: [],
  hiddenColumns: [],
  hiddenLegacyColumns: [],
};
const validHex = (x) => typeof x === "string" && /^#[0-9a-fA-F]{6}$/.test(x);
const clean = (value, fallback, max = 55) =>
  typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : fallback;
const choices = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
export function normalizePrefs(input = {}) {
  const v = input && typeof input === "object" ? input : {};
  const theme = choices(v.theme, [...Object.keys(themes), "custom"], "ocean");
  const colors = themes[theme] || themes.ocean;
  const ids = widgets.map((w) => w[0]);
  const list = (xs, ids) =>
    Array.isArray(xs) ? [...new Set(xs.filter((x) => ids.includes(x)))] : [];
  const hidden = list(v.hiddenWidgets, ids);
  const labels = {};
  for (const key of [
    "overview",
    "inventory",
    "receive",
    "team",
    "companies",
    "returns",
    "history",
    "import",
    "legacy",
    "settings",
  ]) {
    if (typeof v.navLabels?.[key] === "string" && v.navLabels[key].trim())
      labels[key] = v.navLabels[key].trim().slice(0, 35);
  }
  return {
    version: 1,
    theme,
    primary: validHex(v.primary) ? v.primary : colors.primary,
    sidebar: validHex(v.sidebar) ? v.sidebar : colors.sidebar,
    background: validHex(v.background) ? v.background : colors.background,
    brand: clean(v.brand, defaultPrefs.brand, 30),
    subtitle: clean(v.subtitle, defaultPrefs.subtitle, 55),
    workspace: clean(v.workspace, defaultPrefs.workspace, 55),
    density: choices(v.density, ["comfortable", "compact"], "comfortable"),
    fontScale: choices(v.fontScale, ["normal", "large"], "normal"),
    corners: choices(v.corners, ["rounded", "square"], "rounded"),
    defaultInventory: choices(
      v.defaultInventory,
      ["auto", "serial", "sheet"],
      "auto",
    ),
    navLabels: labels,
    widgetOrder: [
      ...list(v.widgetOrder, ids),
      ...ids.filter((id) => !list(v.widgetOrder, ids).includes(id)),
    ],
    hiddenWidgets: hidden.length === ids.length ? hidden.slice(0, -1) : hidden,
    hiddenColumns: list(
      v.hiddenColumns,
      columns.map((c) => c[0]),
    ),
    hiddenLegacyColumns: list(
      v.hiddenLegacyColumns,
      legacyColumns.map((c) => c[0]),
    ),
  };
}
function luminance(hex) {
  const c = hex
    .slice(1)
    .match(/../g)
    .map((a) => parseInt(a, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const contrastRatio = (a, b) =>
  (Math.max(luminance(a), luminance(b)) + 0.05) /
  (Math.min(luminance(a), luminance(b)) + 0.05);
export function readable(bg) {
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#000000")
    ? "#ffffff"
    : "#000000";
}
function blend(hex, target, amount) {
  return (
    "#" +
    hex
      .slice(1)
      .match(/../g)
      .map((v, i) =>
        Math.round(
          parseInt(v, 16) * (1 - amount) +
            parseInt(target.slice(1).match(/../g)[i], 16) * amount,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function preferenceStyle(cfg) {
  const p = normalizePrefs(cfg),
    sideText = readable(p.sidebar),
    bgText = readable(p.background);
  // White cards always retain their original dark text. Background surfaces retain readable dark text.
  const canvas =
    bgText === "#ffffff" ? blend(p.background, "#ffffff", 0.9) : p.background;
  const primaryText = readable(p.primary);
  const soft = blend(p.primary, "#ffffff", 0.89);
  let primaryInk = p.primary;
  while (
    contrastRatio(primaryInk, soft) < 4.5 ||
    contrastRatio(primaryInk, "#ffffff") < 4.5
  )
    primaryInk = blend(primaryInk, "#000000", 0.2);
  const muted = blend(sideText, p.sidebar, 0.18);
  return {
    "--ui-primary": p.primary,
    "--ui-primary-text": primaryText,
    "--ui-primary-ink": primaryInk,
    "--ui-sidebar": p.sidebar,
    "--ui-sidebar-text": sideText,
    "--ui-sidebar-muted":
      contrastRatio(muted, p.sidebar) >= 4.5 ? muted : sideText,
    "--ui-sidebar-hover": blend(p.sidebar, sideText, 0.12),
    "--ui-background": canvas,
    "--ui-soft": soft,
    "--ui-border": blend(p.primary, "#ffffff", 0.74),
    "--ui-radius": p.corners === "square" ? "6px" : "16px",
    "--ui-button-radius": p.corners === "square" ? "5px" : "10px",
    "--ui-row-pad": p.density === "compact" ? "9px" : "15px",
    "--ui-text-scale": p.fontScale === "large" ? "17px" : "15px",
  };
}
const localKey = (id) => "hearing-inventory-preferences-v1:" + (id || "demo");
export function loadPrefs(id, remote) {
  try {
    if (remote) return normalizePrefs(remote);
    return normalizePrefs(
      JSON.parse(localStorage.getItem(localKey(id)) || "{}"),
    );
  } catch {
    return normalizePrefs();
  }
}
export function savePrefs(id, prefs) {
  localStorage.setItem(localKey(id), JSON.stringify(normalizePrefs(prefs)));
}
