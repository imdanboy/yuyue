import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminUserId = process.env.YUYUE_ADMIN_USER_ID;
const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const email = process.argv[2]?.trim().toLowerCase() || null;
const expiresInDays = Number(process.argv[3] ?? "7");

if (!supabaseUrl || !serviceRoleKey || !adminUserId) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and YUYUE_ADMIN_USER_ID in .env.local.");
  process.exit(1);
}

if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 90) {
  console.error("Expiry must be a whole number between 1 and 90 days.");
  process.exit(1);
}

if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("The optional email address is invalid.");
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

const { error } = await supabase.from("invites").insert({
  token_hash: tokenHash,
  created_by: adminUserId,
  email,
  expires_at: expiresAt,
});

if (error) {
  console.error(`Could not create invite: ${error.message}`);
  process.exit(1);
}

console.log(new URL(`/invite/${token}`, siteUrl).toString());
