import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { X509Certificate } from "node:crypto";

// Published by Supabase's own dashboard configuration and SSL connection guide.
const certificateURL =
  "https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt";
export async function supabaseCA(fetcher = fetch) {
  const response = await fetcher(certificateURL, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) fail("CA_DOWNLOAD_FAILED");
  const pem = await response.text();
  if (pem.length > 10000 || !pem.includes("BEGIN CERTIFICATE"))
    fail("INVALID_SUPABASE_CA");
  let certificate;
  try {
    certificate = new X509Certificate(pem);
  } catch {
    fail("INVALID_SUPABASE_CA");
  }
  if (
    !certificate.ca ||
    !certificate.subject.includes("CN=Supabase Root 2021 CA") ||
    !certificate.verify(certificate.publicKey) ||
    Date.now() < Date.parse(certificate.validFrom) ||
    Date.now() > Date.parse(certificate.validTo)
  )
    fail("INVALID_SUPABASE_CA");
  return pem;
}

const migration = fileURLToPath(
  new URL("../database/004-workspace-ui.sql", import.meta.url),
);
const expectedProject = "prj_5UQtR4tOVWeV8rkJtdVVnje3WbxL";
function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}

export function databaseConnection(env, ca) {
  if (env.VERCEL_PROJECT_ID !== expectedProject) fail("WRONG_VERCEL_PROJECT");
  let api;
  try {
    api = new URL(env.SUPABASE_URL);
  } catch {
    fail("MISSING_SUPABASE_URL");
  }
  if (
    api.protocol !== "https:" ||
    !/^[a-z0-9-]+\.supabase\.co$/.test(api.hostname)
  )
    fail("UNEXPECTED_SUPABASE_PROJECT");
  const ref = api.hostname.split(".")[0];
  for (const name of [
    "SUPABASE_POSTGRES_URL",
    "SUPABASE_POSTGRES_PRISMA_URL",
    "SUPABASE_POSTGRES_URL_NON_POOLING",
  ]) {
    if (!env[name]) continue;
    let url;
    try {
      url = new URL(env[name]);
    } catch {
      continue;
    }
    if (!["postgres:", "postgresql:"].includes(url.protocol)) continue;
    const user = decodeURIComponent(url.username);
    if (
      url.hostname !== `db.${ref}.supabase.co` &&
      !(
        url.hostname.endsWith(".pooler.supabase.com") &&
        user === `postgres.${ref}`
      )
    )
      continue;
    // Enforce certificate verification, regardless of connection-string defaults.
    url.searchParams.delete("sslmode");
    url.searchParams.delete("ssl");
    url.searchParams.delete("sslrootcert");
    url.searchParams.delete("sslcert");
    url.searchParams.delete("sslkey");
    return {
      connectionString: url.toString(),
      ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
      connectionTimeoutMillis: 15000,
      options: "-c statement_timeout=30000 -c lock_timeout=5000",
    };
  }
  fail("NO_MATCHING_DATABASE_CONNECTION");
}

async function schemaState(db) {
  const {
    rows: [state],
  } = await db.query(`select
    to_regclass('public.profiles') is not null and to_regclass('public.devices') is not null and to_regclass('public.events') is not null and to_regclass('public.catalog') is not null and to_regclass('public.legacy_records') is not null as inventory,
    to_regclass('public.inventory_personal_ui') is not null as personal,
    to_regclass('public.inventory_workspace_ui') is not null as workspace,
    to_regprocedure('public.save_inventory_ui(text,jsonb,integer)') is not null as saver`);
  if (!state.inventory) fail("INVENTORY_SCHEMA_MISSING");
  if (
    (state.personal || state.workspace || state.saver) &&
    !(state.personal && state.workspace && state.saver)
  )
    fail("PARTIAL_UI_MIGRATION");
  return state;
}
async function counts(db) {
  return (
    await db.query(
      "select (select count(*) from public.devices)::text as devices,(select count(*) from public.legacy_records)::text as legacy,(select count(*) from public.profiles)::text as profiles,(select count(*) from public.events)::text as events",
    )
  ).rows[0];
}
async function verify(db) {
  const {
    rows: [security],
  } = await db.query(`select
    (select count(*)=2 from pg_class where oid in ('public.inventory_personal_ui'::regclass,'public.inventory_workspace_ui'::regclass) and relrowsecurity) as rls,
    not has_table_privilege('authenticated','public.inventory_personal_ui','INSERT,UPDATE,DELETE') and not has_table_privilege('authenticated','public.inventory_workspace_ui','INSERT,UPDATE,DELETE') as protected_writes,
    has_function_privilege('authenticated','public.save_inventory_ui(text,jsonb,integer)','EXECUTE') and not has_function_privilege('anon','public.save_inventory_ui(text,jsonb,integer)','EXECUTE') as rpc,
    exists(select 1 from pg_trigger where tgrelid='public.devices'::regclass and tgname='inventory_ui_required' and tgenabled='O') as trigger`);
  if (!Object.values(security).every(Boolean)) fail("UI_SECURITY_CHECK_FAILED");
  const admin = (
    await db.query(
      "select id from public.profiles where role='admin' order by id limit 1",
    )
  ).rows[0];
  if (!admin) fail("NO_ADMINISTRATOR_PROFILE");
  await db.query("savepoint inventory_ui_probe");
  try {
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [
      admin.id,
    ]);
    await db.query("set local role authenticated");
    const record = (
      await db.query("select data,version from public.inventory_personal_ui")
    ).rows[0];
    const version = record?.version || 0;
    await db.query("select public.save_inventory_ui($1,$2,$3)", [
      "personal",
      JSON.stringify(record?.data || {}),
      version,
    ]);
    await db.query("savepoint stale_ui_probe");
    let rejected = false;
    try {
      await db.query("select public.save_inventory_ui($1,$2,$3)", [
        "personal",
        "{}",
        version,
      ]);
    } catch (e) {
      rejected = e.code === "40001";
    }
    await db.query("rollback to savepoint stale_ui_probe");
    if (!rejected) fail("STALE_WRITE_NOT_REJECTED");
  } finally {
    await db.query("rollback to savepoint inventory_ui_probe");
    await db.query("release savepoint inventory_ui_probe");
  }
}

export async function installWorkspace(db, { apply = false } = {}) {
  const exec = (sql) => (db.exec ? db.exec(sql) : db.query(sql));
  await db.query("begin");
  try {
    const state = await schemaState(db),
      before = await counts(db);
    if (!apply) {
      await db.query("rollback");
      return {
        mode: "check",
        migration: state.personal ? "installed" : "pending",
        inventoryPresent: true,
      };
    }
    // Serialize installers without reading or changing credentials or customer rows.
    await db.query("lock table public.catalog in share row exclusive mode");
    const current = await schemaState(db);
    if (!current.personal) {
      const sql = fs
        .readFileSync(migration, "utf8")
        .replace(/^begin;\s*$/im, "")
        .replace(/^commit;\s*$/im, "");
      await exec(sql);
    }
    await verify(db);
    const after = await counts(db);
    if (JSON.stringify(before) !== JSON.stringify(after))
      fail("INVENTORY_COUNTS_CHANGED");
    await db.query("commit");
    return {
      mode: "apply",
      migration: current.personal ? "already-installed" : "installed",
      inventoryPreserved: true,
      securityChecks: "passed",
      staleWriteCheck: "passed",
    };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let client,
    phase = "configuration";
  try {
    const config = databaseConnection(process.env);
    phase = "certificate";
    config.ssl.ca = await supabaseCA();
    const { Client } = await import("pg");
    client = new Client(config);
    phase = "connection";
    await client.connect();
    phase = "migration";
    const result = await installWorkspace(client, {
      apply: process.argv.includes("--apply"),
    });
    console.log("Inventory workspace installation: " + JSON.stringify(result));
  } catch (e) {
    // Driver errors can contain connection details; never print them or the environment.
    const code = /^[A-Z0-9_]+$/.test(e.code || "") ? e.code : "FAILED";
    console.error(
      `Inventory workspace installation stopped at ${phase} (${code}). No release will be published.`,
    );
    process.exitCode = 1;
  } finally {
    await client?.end().catch(() => {});
  }
}
