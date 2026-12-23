import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { contrastRatio } from "../src/preferences.js";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {}),
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const p = await context.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(process.env.TEST_URL || "http://localhost:5173");
  await p.getByRole("heading", { name: "תמונת מצב", exact: true }).waitFor();
  await p.getByRole("button", { name: "התאמה אישית", exact: true }).click();
  await p.getByLabel("צבע תפריט", { exact: true }).fill("#ffffff");
  await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
  await p
    .getByRole("status")
    .filter({ hasText: "ההגדרות נשמרו בהצלחה" })
    .waitFor();
  const palette = await p.locator(".supplier strong").evaluate((e) => ({
    fg: getComputedStyle(e).color,
    bg: getComputedStyle(e.closest(".sidebar")).backgroundColor,
  }));
  const hex = (rgb) =>
    "#" +
    rgb
      .match(/\d+/g)
      .slice(0, 3)
      .map((n) => (+n).toString(16).padStart(2, "0"))
      .join("");
  assert.ok(contrastRatio(hex(palette.fg), hex(palette.bg)) >= 4.5);
  await p.getByRole("button", { name: "הגדרות בעלים", exact: true }).click();
  await p.getByLabel("שם השדה מספר סידורי", { exact: true }).fill("מספר מכשיר");
  await p
    .getByLabel("הסבר לשדה מספר סידורי", { exact: true })
    .fill("לפי המדבקה שעל המכשיר");
  await p.getByLabel("שם השדה צבע", { exact: true }).fill("גוון גוף");
  await p.getByRole("checkbox", { name: "חובה למלא צבע בשמירה" }).check();
  await p.getByRole("button", { name: "העלאת שדה דגם", exact: true }).click();
  await p.getByLabel("שמות המצבים במחסן", { exact: true }).fill("זמין במחסן");
  await p
    .getByRole("button", {
      name: "שימוש בעיצוב האישי השמור כעיצוב חברה",
      exact: true,
    })
    .click();
  await p
    .getByRole("button", { name: "פרסום הגדרות לכל העובדים", exact: true })
    .click();
  await p
    .getByRole("status")
    .filter({ hasText: "הגדרות הבעלים נשמרו" })
    .waitFor();
  await p.reload();
  await p.getByRole("heading", { name: "תמונת מצב", exact: true }).waitFor();
  await p
    .locator("nav")
    .getByRole("button", { name: "כל המכשירים", exact: true })
    .click();
  await p
    .getByRole("button", { name: "פתיחת מכשיר RX-260100", exact: true })
    .click();
  await p.getByRole("button", { name: "עריכת מכשיר", exact: true }).click();
  const dialog = p.getByRole("dialog");
  assert.equal(
    await dialog.locator("[data-field]").first().getAttribute("data-field"),
    "model",
  );
  assert.equal(
    await dialog.getByLabel("מספר מכשיר *", { exact: true }).inputValue(),
    "RX-260100",
  );
  assert.ok(
    await dialog
      .getByText("לפי המדבקה שעל המכשיר", { exact: true })
      .isVisible(),
  );
  await dialog.getByLabel("גוון גוף *", { exact: true }).selectOption("");
  assert.equal(
    await dialog
      .getByLabel("גוון גוף *", { exact: true })
      .evaluate((e) => e.validity.valueMissing),
    true,
  );
  await p.keyboard.press("Escape");
  // Set a real DOM order for both keyboard and assistive technology.
  await p.getByRole("button", { name: "התאמה אישית", exact: true }).click();
  await p.getByRole("button", { name: "דשבורד ותצוגה", exact: true }).click();
  await p
    .getByRole("button", { name: "הזזה למעלה מדדי מלאי", exact: true })
    .click();
  await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
  await p
    .getByRole("status")
    .filter({ hasText: "ההגדרות נשמרו בהצלחה" })
    .waitFor();
  await p.locator(".brand").click();
  assert.equal(
    await p
      .locator(".dashboard-widgets > [data-widget]")
      .first()
      .getAttribute("data-widget"),
    "metrics",
  );
  for (const width of [320, 360, 390, 768]) {
    await p.setViewportSize({ width, height: 844 });
    await p.getByRole("button", { name: "התאמה אישית", exact: true }).click();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "No horizontal overflow at " + width,
    );
    await p.getByRole("button", { name: "שם וכותרות", exact: true }).click();
    await p
      .getByLabel("שם המערכת", { exact: true })
      .fill(String(width) + "מ".repeat(26));
    await p.getByLabel("שם מסך כל המכשירים").fill("א".repeat(35));
    await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
    const message = p
      .getByRole("status")
      .filter({ hasText: "ההגדרות נשמרו בהצלחה" });
    await message.waitFor();
    assert.ok(
      await message.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }),
      "Save feedback visible at " + width,
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width <= 700)
      await p
        .locator(".mobile-dock")
        .getByRole("button", { name: "בית", exact: true })
        .click();
    else {
      await p.locator(".brand").click();
    }
  }
  const second = await p.context().newPage();
  await second.goto(process.env.TEST_URL || "http://localhost:5173");
  await second
    .getByRole("button", { name: "התאמה אישית", exact: true })
    .click();
  await second.getByRole("button", { name: "שם וכותרות", exact: true }).click();
  await second
    .getByLabel("שם המערכת", { exact: true })
    .fill("טיוטה בלשונית שנייה");
  await p.getByRole("button", { name: "התאמה אישית", exact: true }).click();
  await p.getByRole("button", { name: "שם וכותרות", exact: true }).click();
  await p.getByLabel("שם המערכת", { exact: true }).fill("שמירה בלשונית ראשונה");
  await p.getByRole("button", { name: "שמירת הגדרות", exact: true }).click();
  await second
    .getByRole("alert")
    .filter({ hasText: "ההגדרות השתנו במקום אחר" })
    .waitFor();
  assert.equal(
    await second.getByLabel("שם המערכת", { exact: true }).inputValue(),
    "טיוטה בלשונית שנייה",
  );
  assert.equal(
    await second
      .getByRole("button", { name: "שמירת הגדרות", exact: true })
      .isDisabled(),
    true,
  );
  await second
    .getByRole("button", { name: "ביטול וטעינת הגרסה המעודכנת", exact: true })
    .click();
  assert.equal(
    await second.getByLabel("שם המערכת", { exact: true }).inputValue(),
    "שמירה בלשונית ראשונה",
  );
  await second.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: light-sidebar contrast, shared owner publication, field labels/help/order/required validation, status label, actual dashboard DOM order, 320/360/390/768 widths, long Hebrew labels and visible save feedback",
  );
} finally {
  await browser.close();
}
