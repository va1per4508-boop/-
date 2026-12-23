import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { normalizeWorkspace } from "../src/workspace.js";
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
);
for (const name of [
  "schema.sql",
  "002-admin-import.sql",
  "003-legacy-records.sql",
  "004-workspace-ui.sql",
])
  await db.exec(fs.readFileSync("database/" + name, "utf8"));
const admin = "11111111-1111-4111-8111-111111111111",
  agent = "22222222-2222-4222-8222-222222222222";
await db.query("insert into auth.users values($1),($2)", [admin, agent]);
await db.query(
  "insert into profiles(id,name,role,employee) values($1,'Admin','admin',null),($2,'Agent','agent','עובד לדוגמה 1')",
  [admin, agent],
);
await db.exec("set role authenticated");
const as = (id) =>
  db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
const save = (scope, data, version) =>
  db.query("select save_inventory_ui($1,$2,$3) as saved", [
    scope,
    data === null ? null : JSON.stringify(data),
    version,
  ]);
await as(admin);
assert.equal(
  (await save("personal", { brand: "Admin" }, 0)).rows[0].saved.version,
  1,
);
await assert.rejects(
  () => save("personal", { brand: "Stale tab" }, 0),
  (e) => e.code === "40001",
);
assert.equal(
  (await db.query("select data from inventory_personal_ui")).rows[0].data.brand,
  "Admin",
);
await as(agent);
assert.equal(
  (await db.query("select * from inventory_personal_ui")).rows.length,
  0,
);
await save("personal", { brand: "Agent" }, 0);
await assert.rejects(
  () => save("workspace", normalizeWorkspace(), 0),
  /רק מנהל/,
);
await assert.rejects(
  () => db.query("update inventory_workspace_ui set data=$1", ["{}"]),
  /permission denied/,
);
await as(admin);
const shared = normalizeWorkspace({
  appearance: { brand: "Shared" },
  fieldLabels: { color: "גוון" },
  requiredFields: ["color"],
});
await save("workspace", shared, 0);
await assert.rejects(
  () => save("workspace", shared, 0),
  (e) => e.code === "40001",
);
await assert.rejects(
  () => save("workspace", { requiredFields: ["serial"] }, 1),
  /שדה חובה לא נתמך/,
);
await assert.rejects(
  () => save("personal", { primary: "url(x)" }, 1),
  /צבע לא תקין/,
);
const item = {
  id: "44444444-4444-4444-8444-444444444444",
  serial: "UI-1",
  model: "Reach R-Li",
  side: "ימין",
  batch: "UI",
  received: "2026-12-23",
};
await assert.rejects(
  () => db.query("select receive_devices($1)", [JSON.stringify([item])]),
  /גוון/,
);
assert.equal((await db.query("select * from devices")).rows.length, 0);
await db.query("select receive_devices($1)", [
  JSON.stringify([{ ...item, color: "כסף" }]),
]);
await save("personal", null, 1);
assert.equal(
  (await db.query("select data from inventory_personal_ui")).rows[0].data,
  null,
);
await db.exec("reset role");
assert.equal(
  (
    await db.query(
      "select * from events where data->>'type'='פרסום הגדרות מערכת'",
    )
  ).rows.length,
  1,
);
console.log(
  "PASS: personal isolation, denied direct writes, admin-only shared publication, stale-write rejection, shared inheritance, server-enforced required fields, atomic failed receipt and audit",
);
await db.close();
