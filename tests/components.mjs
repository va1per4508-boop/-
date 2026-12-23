import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { resolve } from "node:path";
import { build } from "vite";
import { JSDOM } from "jsdom";
import { seed } from "../src/data.js";
import {
  defaultPrefs,
  normalizePrefs,
  preferenceStyle,
  contrastRatio,
  loadPrefs,
  savePrefs,
  themes,
} from "../src/preferences.js";
import { normalizeWorkspace, preferenceValue } from "../src/workspace.js";

await build({
  configFile: false,
  logLevel: "error",
  plugins: [
    {
      name: "inventory-test-backend",
      enforce: "pre",
      resolveId(source, importer) {
        if (source === "./store" && importer?.endsWith("/src/App.jsx"))
          return resolve("tests/fixtures/store.js");
      },
    },
  ],
  build: {
    ssr: "src/App.jsx",
    outDir: "work/component-tests",
    emptyOutDir: true,
  },
});
process.env.NODE_ENV = "test";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});
for (const name of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Event",
  "MouseEvent",
  "location",
  "history",
  "localStorage",
  "Storage",
])
  Object.defineProperty(globalThis, name, {
    value: dom.window[name],
    configurable: true,
  });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
window.confirm = () => false;
const React = await import("react");
const { render, screen, act, cleanup } = await import("@testing-library/react");
const user = (await import("@testing-library/user-event")).default.setup();
const { default: App } = await import("../work/component-tests/App.js");
afterEach(() => {
  cleanup();
  localStorage.clear();
});
function setup() {
  const snapshot = {
    ...seed(),
    uiReady: true,
    workspaceUI: { data: normalizeWorkspace(), version: 0 },
    personalUI: null,
  };
  const state = {
    snapshot,
    session: { user: { id: "admin-a", user_metadata: {} } },
    profile: { role: "admin", name: "Audit administrator" },
    profileReads: 0,
    fetches: 0,
    fetchRemote: async () => snapshot,
    saveUI: async (scope, data, version) => ({ data, version: version + 1 }),
  };
  globalThis.inventoryTestBackend = state;
  render(React.createElement(App));
  return state;
}
async function openPrefs() {
  await screen.findByRole("heading", { name: "תמונת מצב", exact: true });
  await user.click(
    screen.getByRole("button", { name: "התאמת המערכת", exact: true }),
  );
}
test("Repeated SIGNED_IN preserves admin permissions, page, and unsaved draft", async () => {
  const state = setup();
  await openPrefs();
  await user.click(
    screen.getByRole("button", { name: "שם וכותרות", exact: true }),
  );
  await user.type(
    screen.getByLabelText("שם המערכת", { exact: true }),
    " draft",
  );
  const draft = screen.getByLabelText("שם המערכת", { exact: true }).value,
    fetches = state.fetches;
  await act(async () => state.onAuth("SIGNED_IN", { ...state.session }));
  assert.equal(
    screen.getByLabelText("שם המערכת", { exact: true }).value,
    draft,
  );
  assert.ok(screen.getByRole("button", { name: "ניהול ועריכה", exact: true }));
  assert.equal(state.profileReads, 1);
  assert.equal(state.fetches, fetches);
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  assert.ok(event.defaultPrevented);
  await user.click(
    screen.getByRole("link", { name: /מלאי ניהול מכשירי שמיעה/ }),
  );
  assert.ok(screen.getByRole("heading", { name: "התאמת המערכת", exact: true }));
});
test("Slow saves lock every editor; save failure keeps the draft for retry", async () => {
  const state = setup();
  let complete;
  state.saveUI = () =>
    new Promise((resolve) => {
      complete = resolve;
    });
  await openPrefs();
  await user.click(
    screen.getByRole("button", { name: "שם וכותרות", exact: true }),
  );
  const brand = screen.getByLabelText("שם המערכת", { exact: true });
  await user.clear(brand);
  await user.type(brand, "Version A");
  await user.click(
    screen.getByRole("button", { name: "שמירת הגדרות", exact: true }),
  );
  assert.ok(brand.matches(":disabled"));
  await user.type(brand, "Version B");
  assert.equal(brand.value, "Version A");
  await act(async () =>
    complete({
      data: normalizePrefs({ ...defaultPrefs, brand: "Version A" }),
      version: 1,
    }),
  );
  await screen.findByRole("status");
  assert.equal(brand.value, "Version A");
  await user.type(brand, " retry");
  state.saveUI = async () => {
    throw Error("Network offline");
  };
  await user.click(
    screen.getByRole("button", { name: "שמירת הגדרות", exact: true }),
  );
  assert.match(
    (await screen.findByRole("alert")).textContent,
    /Network offline/,
  );
  assert.equal(brand.value, "Version A retry");
  state.saveUI = async (scope, data, version) => ({
    data,
    version: version + 1,
  });
  await user.click(
    screen.getByRole("button", { name: "שמירת הגדרות", exact: true }),
  );
  await screen.findByRole("status");
});
test("A failed sign-out/save race cannot restore the previous user snapshot", async () => {
  const state = setup();
  await openPrefs();
  let release;
  state.fetchRemote = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await user.click(screen.getByRole("button", { name: "רענון נתונים" }));
  await act(async () => state.onAuth("SIGNED_OUT", null));
  await act(async () => release({ ...seed(), devices: [], uiReady: true }));
  assert.ok(screen.getByRole("button", { name: "כניסה למערכת" }));
  assert.equal(
    screen.queryByRole("heading", { name: "תמונת מצב", exact: true }),
    null,
  );
});
test("Preference validation, user isolation, inheritance and palette contrast", () => {
  savePrefs("A", { ...defaultPrefs, brand: "A" });
  savePrefs("B", { ...defaultPrefs, brand: "B" });
  assert.equal(loadPrefs("A").brand, "A");
  assert.equal(loadPrefs("B").brand, "B");
  localStorage.setItem("hearing-inventory-preferences-v1:A", "{");
  assert.equal(loadPrefs("A").brand, defaultPrefs.brand);
  assert.equal(
    normalizePrefs({ widgetOrder: ["metrics", "metrics", "bad"] }).widgetOrder
      .length,
    5,
  );
  assert.equal(
    normalizePrefs({
      hiddenWidgets: ["quick", "metrics", "distribution", "devices", "recent"],
    }).hiddenWidgets.length,
    4,
  );
  assert.equal(
    normalizePrefs({ primary: "invalid" }).primary,
    defaultPrefs.primary,
  );
  assert.equal(
    preferenceValue(
      {
        personalUI: { data: null },
        workspaceUI: { data: { appearance: { brand: "Shared" } } },
      },
      { user: { user_metadata: { inventory_ui: { brand: "Old" } } } },
    ).brand,
    "Shared",
  );
  const colors = [
    ...Object.values(themes).map((t) => t.primary),
    "#ffffff",
    "#000000",
    "#777777",
    "#ffff00",
    "#00ff00",
    "#ff00ff",
  ];
  for (const primary of colors)
    for (const sidebar of colors) {
      const style = preferenceStyle({ primary, sidebar });
      assert.ok(contrastRatio(style["--ui-primary-text"], primary) >= 4.5);
      assert.ok(contrastRatio(style["--ui-sidebar-text"], sidebar) >= 4.5);
      assert.ok(contrastRatio(style["--ui-sidebar-muted"], sidebar) >= 4.5);
      assert.ok(
        contrastRatio(style["--ui-primary-ink"], style["--ui-soft"]) >= 4.5,
      );
    }
});
test("An external preference revision preserves a dirty draft and requires explicit reload", async () => {
  const state = setup();
  await openPrefs();
  await user.click(
    screen.getByRole("button", { name: "שם וכותרות", exact: true }),
  );
  const brand = screen.getByLabelText("שם המערכת", { exact: true });
  await user.clear(brand);
  await user.type(brand, "Local draft");
  state.snapshot.personalUI = {
    data: normalizePrefs({ brand: "Other tab" }),
    version: 1,
  };
  await user.click(screen.getByRole("button", { name: "רענון נתונים" }));
  await screen.findByRole("alert");
  assert.equal(brand.value, "Local draft");
  assert.ok(
    screen.getByRole("button", { name: "שמירת הגדרות", exact: true }).disabled,
  );
  await user.click(
    screen.getByRole("button", { name: "ביטול וטעינת הגרסה המעודכנת" }),
  );
  assert.equal(brand.value, "Other tab");
});
test("Workspace edits survive tab switches; inheritance follows later shared publication", async () => {
  const state = setup();
  await openPrefs();
  await user.click(
    screen.getByRole("button", { name: "הגדרות בעלים", exact: true }),
  );
  await user.type(
    screen.getByLabelText("שם השדה צבע", { exact: true }),
    "Custom color",
  );
  await user.click(
    screen.getByRole("button", { name: "שם וכותרות", exact: true }),
  );
  await user.click(
    screen.getByRole("button", { name: "הגדרות בעלים", exact: true }),
  );
  assert.equal(
    screen.getByLabelText("שם השדה צבע", { exact: true }).value,
    "Custom color",
  );
  await user.click(
    screen.getByRole("button", { name: "ביטול עריכת בעלים", exact: true }),
  );
  state.snapshot.workspaceUI = {
    data: normalizeWorkspace({ appearance: { brand: "Shared v1" } }),
    version: 1,
  };
  state.snapshot.personalUI = { data: null, version: 1 };
  await user.click(screen.getByRole("button", { name: "רענון נתונים" }));
  await screen.findByRole("link", { name: "Shared v1 ניהול מכשירי שמיעה" });
  state.snapshot.workspaceUI = {
    data: normalizeWorkspace({ appearance: { brand: "Shared v2" } }),
    version: 2,
  };
  await user.click(screen.getByRole("button", { name: "רענון נתונים" }));
  await screen.findByRole("link", { name: "Shared v2 ניהול מכשירי שמיעה" });
});
test("Shared design updates also flag conflicts for inherited, unsaved personal edits", async () => {
  const state = setup();
  await openPrefs();
  await user.click(
    screen.getByRole("button", { name: "שם וכותרות", exact: true }),
  );
  const input = screen.getByLabelText("שם המערכת", { exact: true });
  await user.clear(input);
  await user.type(input, "Local design");
  state.snapshot.workspaceUI = {
    data: normalizeWorkspace({ appearance: { brand: "New company design" } }),
    version: 1,
  };
  await user.click(screen.getByRole("button", { name: "רענון נתונים" }));
  await screen.findByRole("alert");
  assert.equal(input.value, "Local design");
  assert.ok(
    screen.getByRole("button", { name: "שמירת הגדרות", exact: true }).disabled,
  );
});
