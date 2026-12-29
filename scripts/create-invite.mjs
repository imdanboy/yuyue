import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const adminUserId = process.env.YUYUE_ADMIN_USER_ID;
const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const studentName = process.argv[2]?.trim() ?? "";
const email = process.argv[3]?.trim().toLowerCase() ?? "";
const expiresInDays = Number(process.argv[4] ?? "7");

if (!supabaseUrl || !secretKey || !adminUserId) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, and YUYUE_ADMIN_USER_ID in .env.local.");
  process.exit(1);
}

if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 90) {
  console.error("Expiry must be a whole number between 1 and 90 days.");
  process.exit(1);
}

if (!studentName || studentName.length > 120) {
  console.error("Provide a student name between 1 and 120 characters.");
  process.exit(1);
}

if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Provide a valid student email address.");
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

const { error } = await supabase.from("invites").insert({
  token_hash: tokenHash,
  created_by: adminUserId,
  student_name: studentName,
  email,
  expires_at: expiresAt,
});

if (error) {
  console.error(`Could not create invite: ${error.message}`);
  process.exit(1);
}

console.log(new URL(`/invite/${token}`, siteUrl).toString());
