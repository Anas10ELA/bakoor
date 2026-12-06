// Moves one Base44 account to Appwrite (letter Q): reads the website's
// «نزّل بياناتي» file and creates its rows for the person's Appwrite account,
// each with its Base44 id and the owner-only permissions the app uses.
//
//   node scripts/migrate-base44.mjs <bakoor-data-….json> [--user <appwriteUserId>] [--write]
//
// Without --write it only reads the file and prints what it would create
// (nothing is sent anywhere). With --write it needs --user (the person's id
// in Appwrite: they sign in to the app once first, by Google or a new
// password) and APPWRITE_API_KEY in the environment (a server key with
// users.read and rows.write; never printed). Rows already there are skipped,
// so running it again is safe. Run it only with the owner's approval.
import { readFile } from "node:fs/promises";
import { register } from "node:module";

register("../tests/aliasHooks.mjs", import.meta.url);
const { migrationRows } = await import("../src/lib/base44Migration.js");
const { APPWRITE_DATABASE } = await import("../src/lib/appwriteRows.js");

const ENDPOINT = process.env.APPWRITE_ENDPOINT || "https://fra.cloud.appwrite.io/v1";
const PROJECT = process.env.APPWRITE_PROJECT || "bakoor";

function parseArgs(argv) {
  const args = { file: null, user: null, write: false };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--write") args.write = true;
    else if (value === "--user") args.user = argv[(index += 1)] || null;
    else if (!args.file) args.file = value;
    else throw new Error(`unknown argument: ${value}`);
  }
  return args;
}

async function appwrite(path, { method = "GET", body, key }) {
  const response = await fetch(`${ENDPOINT}${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Appwrite-Project": PROJECT, "X-Appwrite-Key": key },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) throw new Error("usage: node scripts/migrate-base44.mjs <export.json> [--user <appwriteUserId>] [--write]");
  const key = process.env.APPWRITE_API_KEY;
  if (args.write && !key) throw new Error("APPWRITE_API_KEY is not set");
  if (args.write && !args.user) throw new Error("--user <appwriteUserId> is required with --write");
  const document = JSON.parse(await readFile(args.file, "utf8"));
  const { rows, skipped, counts } = migrationRows(document, args.user || "USER_ID");

  console.log(`${args.write ? "Writing" : "Dry run (nothing sent)"}: ${rows.length} rows`);
  for (const [entity, count] of Object.entries(counts)) console.log(`  ${entity.padEnd(15)} ${count}`);
  for (const item of skipped) console.log(`  skipped ${item.entity} ${item.id ?? "(no id)"}: ${item.reason}`);
  if (!args.write) return;

  const user = await appwrite(`/users/${encodeURIComponent(args.user)}`, { key });
  if (user.status !== 200) throw new Error(`Appwrite user ${args.user} not found (${user.status} ${user.payload?.type || ""})`);

  let created = 0;
  let already = 0;
  for (const row of rows) {
    const result = await appwrite(`/tablesdb/${APPWRITE_DATABASE}/tables/${row.table}/rows`, {
      method: "POST",
      key,
      body: { rowId: row.rowId, data: row.data, permissions: row.permissions },
    });
    if (result.status === 201 || result.status === 200) created += 1;
    else if (result.status === 409) already += 1;
    else throw new Error(`${row.entity} ${row.rowId}: ${result.status} ${result.payload?.type || ""} ${result.payload?.message || ""}`.trim());
  }
  console.log(`Done: ${created} created, ${already} already there.`);
}

main().catch((error) => {
  console.error(`FAIL ${error.message}`);
  process.exit(1);
});
