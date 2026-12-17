// Read-only Supabase connectivity + RLS probe. Never prints secrets.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
const get = (k) => (env.match(new RegExp(`^${k}=(.*)$`, "m")) || [])[1]?.trim();
const URL_ = get("VITE_SUPABASE_URL");
const KEY = get("VITE_SUPABASE_KEY");

if (!URL_ || !KEY) {
  console.log("MISSING ENV: VITE_SUPABASE_URL / VITE_SUPABASE_KEY");
  process.exit(1);
}
console.log(`env OK (url host: ${new URL(URL_).host}, key length: ${KEY.length})`);

const sb = createClient(URL_, KEY, { auth: { persistSession: false } });

const TABLES = [
  "weekly_schedule",
  "class_history",
  "holidays",
  "exams",
  "tasks",
  "holiday_class_history",
];

console.log("\n== TABLES (anon, no session) ==");
for (const t of TABLES) {
  const { data, error } = await sb.from(t).select("*").limit(1);
  if (!error) {
    console.log(`  ${t}: SELECT OK (rows returned: ${data.length})  <-- RLS allows anon read OR RLS disabled`);
  } else {
    console.log(`  ${t}: ${error.code || ""} ${String(error.message).slice(0, 120)}`);
  }
}

console.log("\n== RPC existence (invalid types => error before body runs, no side effects) ==");
const rpcs = [
  ["create_holiday", { p_name: 1, p_start_date: "not-a-date", p_end_date: "not-a-date" }],
  ["record_holiday_classes_for_date", { p_date: "not-a-date" }],
];
for (const [fn, args] of rpcs) {
  const { error } = await sb.rpc(fn, args);
  if (!error) {
    console.log(`  ${fn}: UNEXPECTED SUCCESS (check signature)`);
  } else {
    const msg = String(error.message);
    const notFound = /does not exist|Could not find the function|not find a function/i.test(msg);
    console.log(`  ${fn}: ${notFound ? "NOT FOUND ->" : "EXISTS (failed as expected:)" } ${msg.slice(0, 130)}`);
  }
}

console.log("\n== AUTH (session state) ==");
const { data: { session } } = await sb.auth.getSession();
console.log(`  anon session: ${session ? "present" : "none (unauthenticated probe)"}`);
