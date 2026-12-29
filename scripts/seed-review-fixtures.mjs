import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!supabaseUrl || !secretKey) {
  fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY for the local Supabase project.");
}

const hostname = new URL(supabaseUrl).hostname.replace(/^\[|\]$/g, "");
if (!new Set(["localhost", "127.0.0.1", "::1"]).has(hostname)) {
  fail("Refusing to seed non-local Supabase. Fixture accounts and bookings may only be added to localhost.");
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

const teacherFixture = { email: "review-teacher@example.test", name: "검수용 선생님", role: "admin" };
const studentFixtures = Array.from({ length: 5 }, (_, index) => ({
  email: `review-student-${String(index + 1).padStart(2, "0")}@example.test`,
  name: `검수 학생 ${index + 1}`,
  role: "student",
}));

async function getOrCreateUser(fixture) {
  const { data: userPage, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw listError;

  let user = userPage.users.find((candidate) => candidate.email?.toLowerCase() === fixture.email);
  if (!user) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: fixture.email,
      password: randomBytes(32).toString("base64url"),
      email_confirm: true,
      user_metadata: { name: fixture.name },
    });
    if (error) throw error;
    user = data.user;
  }

  const { error: profileError } = await supabase.from("profiles").upsert({
    id: user.id,
    email: fixture.email,
    role: fixture.role,
    status: "active",
    name: fixture.name,
  }, { onConflict: "id" });
  if (profileError) throw profileError;

  return user;
}

function getSeoulDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function moveSundayToMonday(dateKey) {
  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return weekday === 0 ? shiftDateKey(dateKey, 1) : dateKey;
}

async function assertSchedulingSchema() {
  const [weekly, slots, requests] = await Promise.all([
    supabase.from("weekly_availability").select("weekday").limit(1),
    supabase.from("slots").select("id, source").limit(1),
    supabase.from("lesson_requests").select("id").limit(1),
  ]);
  const schemaError = weekly.error ?? slots.error ?? requests.error;
  if (schemaError) {
    throw new Error(`Apply local scheduling migrations before seeding fixtures: ${schemaError.message}`);
  }
}

async function ensureSlot(teacherId, date, time) {
  const startsAt = new Date(`${date}T${time}:00+09:00`).toISOString();
  const { data: existing, error: lookupError } = await supabase
    .from("slots")
    .select("id, created_by, source")
    .eq("starts_at", startsAt)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    return existing.created_by === teacherId && existing.source === "request"
      ? { id: existing.id, created: false }
      : null;
  }

  const { data, error } = await supabase.from("slots").insert({
    created_by: teacherId,
    starts_at: startsAt,
    duration_min: 60,
    capacity: null,
    approval_mode: "instant",
    status: "closed",
    note: "",
    source: "request",
  }).select("id").single();
  if (error) throw error;
  return { id: data.id, created: true };
}

async function ensureConfirmedBooking(slotId, studentId) {
  const { data: existing, error: lookupError } = await supabase
    .from("bookings")
    .select("id")
    .eq("slot_id", slotId)
    .eq("user_id", studentId)
    .in("status", ["confirmed", "pending"])
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return false;

  const { error } = await supabase.from("bookings").insert({ slot_id: slotId, user_id: studentId, status: "confirmed" });
  if (error) throw error;
  return true;
}

async function main() {
  await assertSchedulingSchema();
  const teacher = await getOrCreateUser(teacherFixture);
  const students = await Promise.all(studentFixtures.map(getOrCreateUser));
  const optionalDetails = [
    { age: 10, lesson_note: "수업 안내는 앱 알림 선호" },
    { age: 12, lesson_note: "평일 오후 수업 선호" },
    { age: 9, lesson_note: "" },
  ];
  for (const [index, details] of optionalDetails.entries()) {
    const { data: existingDetails, error: lookupError } = await supabase
      .from("student_private_details")
      .select("student_id")
      .eq("student_id", students[index].id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existingDetails) continue;
    const { error } = await supabase.from("student_private_details").upsert({
      student_id: students[index].id,
      ...details,
      updated_by: teacher.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "student_id" });
    if (error) throw error;
  }
  const today = getSeoulDateKey();
  const [year, month] = today.split("-");
  const monthStart = `${year}-${month}-01`;
  const offsets = [-7, -3, 1, 4, 7, 10, 14, 17, 21, 24, 28, 31, 34, 38];
  const dates = [...new Set(offsets.map((offset) => moveSundayToMonday(shiftDateKey(monthStart, offset))))];
  const times = ["10:00", "13:00", "16:00"];
  let insertedSlots = 0;
  let reusedSlots = 0;
  let insertedBookings = 0;
  let skippedSlots = 0;

  for (const [index, date] of dates.entries()) {
    const slot = await ensureSlot(teacher.id, date, times[index % times.length]);
    if (!slot) {
      skippedSlots += 1;
      continue;
    }
    if (slot.created) insertedSlots += 1;
    else reusedSlots += 1;

    const studentIndexes = index % 4 === 1
      ? [index % students.length, (index + 2) % students.length]
      : [index % students.length];
    for (const studentIndex of studentIndexes) {
      if (await ensureConfirmedBooking(slot.id, students[studentIndex].id)) insertedBookings += 1;
    }
  }

  console.log("Local review fixtures are ready (no passwords stored or displayed).");
  console.log(`Students: ${studentFixtures.map((fixture) => fixture.email).join(", ")}`);
  console.log(`Teacher: ${teacherFixture.email}`);
  console.log(`Confirmed bookings added: ${insertedBookings}; time slots added/reused: ${insertedSlots}/${reusedSlots}; conflicting existing slots skipped: ${skippedSlots}.`);
  console.log("Use the local Supabase email inbox at http://127.0.0.1:54324 to retrieve a one-time login code.");
}

main().catch((error) => fail(`Could not seed local review fixtures: ${error.message}`));
