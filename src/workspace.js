import { normalizePrefs } from "./preferences.js";
import { statuses, actions } from "./data.js";

export const deviceFields = {
  serial: "מספר סידורי",
  model: "דגם",
  side: "צד",
  color: "צבע",
  company: "חברה",
  employee: "עובד אחראי",
  client: "לקוח",
  barcode: "ברקוד נוסף",
  received: "תאריך קליטה",
  batch: "משלוח",
  trialUntil: "סיום ניסיון",
  notes: "הערות",
};
export const optionalRequiredFields = [
  "color",
  "company",
  "barcode",
  "received",
  "batch",
  "notes",
];
const textMap = (input, keys, max) =>
  Object.fromEntries(
    keys
      .filter((key) => typeof input?.[key] === "string" && input[key].trim())
      .map((key) => [key, input[key].trim().slice(0, max)]),
  );
export function normalizeWorkspace(input = {}) {
  const v = input || {},
    keys = Object.keys(deviceFields);
  const order = Array.isArray(v.fieldOrder)
    ? [...new Set(v.fieldOrder.filter((key) => keys.includes(key)))]
    : [];
  return {
    appearance: v.appearance ? normalizePrefs(v.appearance) : null,
    fieldLabels: textMap(v.fieldLabels, keys, 55),
    fieldHelp: textMap(v.fieldHelp, keys, 200),
    fieldOrder: [...order, ...keys.filter((key) => !order.includes(key))],
    requiredFields: optionalRequiredFields.filter(
      (key) =>
        Array.isArray(v.requiredFields) && v.requiredFields.includes(key),
    ),
    statusLabels: textMap(v.statusLabels, Object.keys(statuses), 55),
    actionLabels: textMap(v.actionLabels, Object.keys(actions), 55),
  };
}
export function validateWorkspaceDevice(device, config) {
  const ui = normalizeWorkspace(config);
  for (const key of ui.requiredFields) {
    if (!String(device[key] ?? "").trim())
      throw new Error("יש למלא " + (ui.fieldLabels[key] || deviceFields[key]));
  }
}
export function preferenceValue(data, session) {
  // A saved null explicitly means inheritance, including for migrated accounts.
  const personal = data.personalUI;
  if (personal)
    return normalizePrefs(
      personal.data || data.workspaceUI?.data?.appearance || {},
    );
  return normalizePrefs(
    session?.user?.user_metadata?.inventory_ui ||
      data.workspaceUI?.data?.appearance ||
      {},
  );
}
