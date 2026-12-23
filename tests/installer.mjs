import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  databaseConnection,
  installWorkspace,
  supabaseCA,
} from "../scripts/install-workspace.mjs";
const db = new PGlite();
await assert.rejects(
  () => supabaseCA(async () => ({ ok: false })),
  /CA_DOWNLOAD_FAILED/,
);
await assert.rejects(
  () =>
    supabaseCA(async (url, options) => {
      assert.ok(url.startsWith("https://supabase-downloads."));
      assert.equal(options.redirect, "error");
      return { ok: true, text: async () => "invalid certificate" };
    }),
  /INVALID_SUPABASE_CA/,
);
await db.exec(
  "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
);
for (const name of [
  "schema.sql",
  "002-admin-import.sql",
  "003-legacy-records.sql",
])
  await db.exec(fs.readFileSync("database/" + name, "utf8"));
const id = "11111111-1111-4111-8111-111111111111";
await db.query("insert into auth.users values($1)", [id]);
await db.query(
  "insert into profiles(id,name,role) values($1,'Test administrator','admin')",
  [id],
);
assert.equal((await installWorkspace(db)).migration, "pending");
assert.equal(
  (await db.query("select to_regclass('public.inventory_personal_ui') as t"))
    .rows[0].t,
  null,
);
assert.equal(
  (await installWorkspace(db, { apply: true })).migration,
  "installed",
);
assert.equal(
  (await db.query("select count(*)::int as n from inventory_personal_ui"))
    .rows[0].n,
  0,
);
assert.equal(
  (await installWorkspace(db, { apply: true })).migration,
  "already-installed",
);
const env = {
  VERCEL_PROJECT_ID: "prj_5UQtR4tOVWeV8rkJtdVVnje3WbxL",
  SUPABASE_URL: "https://testref.supabase.co",
  SUPABASE_POSTGRES_URL:
    "postgres://postgres.testref:example@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require",
};
assert.equal(databaseConnection(env).ssl.rejectUnauthorized, true);
assert.ok(!databaseConnection(env).connectionString.includes("sslmode"));
assert.throws(
  () => databaseConnection({ ...env, VERCEL_PROJECT_ID: "other" }),
  /WRONG_VERCEL_PROJECT/,
);
assert.throws(
  () =>
    databaseConnection({ ...env, SUPABASE_URL: "https://other.supabase.co" }),
  /NO_MATCHING_DATABASE_CONNECTION/,
);
await db.exec("drop table inventory_personal_ui");
await assert.rejects(
  () => installWorkspace(db, { apply: true }),
  /PARTIAL_UI_MIGRATION/,
);
console.log(
  "PASS: read-only preflight, transactional installation, live RPC probes rolled back, idempotent rerun, strict TLS, project binding and partial-schema refusal",
);
await db.close();
