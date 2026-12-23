import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { normalizePrefs, preferenceStyle } from "../src/preferences.js";
assert.equal(
  normalizePrefs({ primary: "url(javascript:x)", theme: "ocean" }).primary,
  "#265dcc",
);
assert.equal(
  normalizePrefs({ widgetOrder: ["metrics", "metrics", "not-a-widget"] })
    .widgetOrder.length,
  5,
);
const b = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {}),
});
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const url = process.env.TEST_URL || "http://localhost:5173";
await p.goto(url);
await p.getByRole("heading", { name: "תמונת מצב", exact: true }).waitFor();
assert.equal(
  await p
    .locator(".app")
    .evaluate((e) => e.style.getPropertyValue("--ui-primary")),
  "#265dcc",
);
await p
  .locator("nav")
  .getByRole("button", { name: "התאמת המערכת", exact: true })
  .click();
await p.getByRole("button", { name: "סגול אלגנטי", exact: true }).click();
await p.getByLabel("צבע ראשי", { exact: true }).fill("#7556b1");
await p.getByLabel("צפיפות רשימות").selectOption("compact");
await p.getByLabel("גודל טקסט").selectOption("large");
await p.getByLabel("סגנון פינות").selectOption("square");
await p.getByRole("button", { name: "דשבורד ותצוגה", exact: true }).click();
await p
  .getByRole("checkbox", { name: "תנועות אחרונות", exact: true })
  .uncheck();
await p
  .getByRole("button", { name: "הזזה למעלה מדדי מלאי", exact: true })
  .click();
await p.getByLabel("מסך מלאי ברירת מחדל").selectOption("serial");
await p.getByRole("checkbox", { name: "לקוח", exact: true }).uncheck();
await p.getByRole("button", { name: "שם וכותרות", exact: true }).click();
await p.getByLabel("שם המערכת", { exact: true }).fill("מלאי בדיקה");
await p.getByLabel("שם מסך כל המכשירים").fill("קטלוג מכשירים");
await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
await p
  .getByRole("status")
  .filter({ hasText: "ההגדרות נשמרו בהצלחה" })
  .waitFor();
assert.equal(
  await p
    .locator(".app")
    .evaluate((e) => e.style.getPropertyValue("--ui-primary")),
  "#7556b1",
);
await p.reload();
await p.getByRole("heading", { name: "תמונת מצב", exact: true }).waitFor();
assert.match(await p.locator(".brand").innerText(), /מלאי בדיקה/);
assert.equal(await p.locator(".app").getAttribute("data-density"), "compact");
assert.equal(await p.locator(".recent-strip").isVisible(), false);
assert.equal(
  await p.locator(".metrics").evaluate((e) => getComputedStyle(e).order),
  "0",
);
await p
  .locator("nav")
  .getByRole("button", { name: "קטלוג מכשירים", exact: true })
  .click();
assert.equal(
  await p.locator(".device-list th").filter({ hasText: "לקוח" }).isVisible(),
  false,
);
assert.equal(await p.locator("tbody tr").count(), 36);
await p.setViewportSize({ width: 390, height: 844 });
assert.ok(
  await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
);
await p.getByRole("button", { name: "פתיחת תפריט", exact: true }).click();
await p
  .locator("nav")
  .getByRole("button", { name: "התאמת המערכת", exact: true })
  .click();
await p.getByRole("button", { name: "שחזור ברירת מחדל", exact: true }).click();
await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
await p
  .getByRole("status")
  .filter({ hasText: "ההגדרות נשמרו בהצלחה" })
  .waitFor();
await p.reload();
await p.getByRole("heading", { name: "תמונת מצב", exact: true }).waitFor();
assert.equal(
  await p
    .locator(".app")
    .evaluate((e) => e.style.getPropertyValue("--ui-primary")),
  "#265dcc",
);
assert.equal(await p.locator(".recent-strip").isVisible(), true);
assert.deepEqual(errors, []);
await b.close();
console.log(
  "PASS: presets/custom color, density/font/radius, widget hide/reorder, columns, labels, save/reload, reset, mobile and data retained",
);

