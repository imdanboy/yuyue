"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { InviteActionState } from "@/app/admin/students/invite-form";
import { getSiteUrl } from "@/lib/supabase/config";
import { getSeoulDateKey } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function adminError(error: { message: string }) {
  if (error.message.includes("slot_time_conflict")) return "overlap";
  if (error.message.includes("slot_must_be_in_future")) return "past";
  if (error.message.includes("slot_already_started")) return "started";
  if (error.message.includes("lesson_request_time_conflict")) return "request-conflict";
  if (error.message.includes("lesson_request_outside_availability")) return "request-hours-changed";
  if (error.message.includes("lesson_request_already_started")) return "request-started";
  if (error.message.includes("lesson_request_not_pending")) return "request-not-pending";
  if (error.message.includes("booking_not_pending")) return "not-pending";
  if (error.message.includes("booking_not_found")) return "not-found";
  return "error";
}

export async function saveWeeklyAvailability(formData: FormData) {
  const windows = Array.from({ length: 7 }, (_, weekday) => {
    const isOpen = formData.get(`isOpen_${weekday}`) === "on";
    const opensAt = String(formData.get(`opensAt_${weekday}`) ?? "");
    const closesAt = String(formData.get(`closesAt_${weekday}`) ?? "");
    return {
      weekday,
      is_open: isOpen,
      opens_at: isOpen ? opensAt : null,
      closes_at: isOpen ? closesAt : null,
      updated_at: new Date().toISOString(),
    };
  });
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (windows.some((window) => window.is_open && (
    !window.opens_at || !window.closes_at || !timePattern.test(window.opens_at) ||
    !timePattern.test(window.closes_at) ||
    Number(window.closes_at.slice(0, 2)) * 60 + Number(window.closes_at.slice(3)) -
      (Number(window.opens_at.slice(0, 2)) * 60 + Number(window.opens_at.slice(3))) < 60
  ))) redirect("/admin/slots?result=invalid");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { error } = await supabase.from("weekly_availability").upsert(windows, { onConflict: "weekday" });
  revalidatePath("/");
  revalidatePath("/admin/slots");
  redirect(`/admin/slots?result=${error ? "error" : "weekly-saved"}`);
}

export async function saveDateAvailability(formData: FormData) {
  const serviceDate = String(formData.get("serviceDate") ?? "");
  const isOpen = formData.get("isOpen") === "on";
  const opensAt = String(formData.get("opensAt") ?? "");
  const closesAt = String(formData.get("closesAt") ?? "");
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const isValidOpenWindow = !isOpen || (
    timePattern.test(opensAt) && timePattern.test(closesAt) &&
    Number(closesAt.slice(0, 2)) * 60 + Number(closesAt.slice(3)) -
      (Number(opensAt.slice(0, 2)) * 60 + Number(opensAt.slice(3))) >= 60
  );
  if (!datePattern.test(serviceDate) || serviceDate < getSeoulDateKey() || !isValidOpenWindow) {
    redirect("/admin/slots?result=invalid");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("date_availability_overrides").upsert({
    service_date: serviceDate,
    is_open: isOpen,
    opens_at: isOpen ? opensAt : null,
    closes_at: isOpen ? closesAt : null,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "service_date" });
  revalidatePath("/");
  revalidatePath("/admin/slots");
  redirect(`/admin/slots?result=${error ? "error" : "date-saved"}`);
}

export async function clearDateAvailability(formData: FormData) {
  const serviceDate = String(formData.get("serviceDate") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) redirect("/admin/slots?result=invalid");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { error } = await supabase.from("date_availability_overrides").delete().eq("service_date", serviceDate);
  revalidatePath("/");
  revalidatePath("/admin/slots");
  redirect(`/admin/slots?result=${error ? "error" : "date-cleared"}`);
}

export async function resolveLessonRequest(formData: FormData) {
  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(requestId) || !["approve", "approve_all", "reject"].includes(decision)) {
    redirect("/admin?requestResult=invalid");
  }

  const { data, error } = await supabase.rpc("resolve_lesson_request", {
    p_request_id: requestId,
    p_decision: decision,
  });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  const result = error ? adminError(error) : decision === "reject" ? "rejected" : "approved";
  const count = error || decision === "reject" ? "" : `&approved=${data ?? 0}`;
  redirect(`/admin?requestResult=${result}${count}`);
}

export async function resolveBooking(formData: FormData) {
  const bookingId = String(formData.get("bookingId") ?? "");
  const status = String(formData.get("status") ?? "");
  const returnTo = formData.get("returnTo") === "/admin/classes" ? "/admin/classes" : "/admin";
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(bookingId) || !["confirmed", "cancelled"].includes(status)) {
    redirect(`${returnTo}?result=invalid`);
  }

  const { error } = await supabase.rpc("resolve_booking", { p_booking_id: bookingId, p_status: status });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  revalidatePath("/admin/classes");
  redirect(`${returnTo}?result=${error ? adminError(error) : status === "confirmed" ? "approved" : "cancelled"}`);
}

export async function setStudentStatus(formData: FormData) {
  const studentId = String(formData.get("studentId") ?? "");
  const status = String(formData.get("status") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(studentId) || !["active", "suspended"].includes(status)) {
    redirect("/admin/students?result=invalid");
  }

  const { error } = await supabase.from("profiles").update({ status }).eq("id", studentId).eq("role", "student");
  revalidatePath("/admin/students");
  revalidatePath("/");
  redirect(`/admin/students?result=${error ? "error" : "updated"}`);
}

export async function saveStudentPrivateDetails(formData: FormData) {
  const studentId = String(formData.get("studentId") ?? "");
  const ageValue = String(formData.get("age") ?? "").trim();
  const lessonNote = String(formData.get("lessonNote") ?? "").trim();
  const age = ageValue ? Number(ageValue) : null;
  if (
    !/^[0-9a-f-]{36}$/i.test(studentId) ||
    (ageValue && (!/^\d{1,3}$/.test(ageValue) || age === null || age < 1 || age > 120)) ||
    lessonNote.length > 1000
  ) {
    redirect("/admin/students?result=details-invalid");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: student, error: studentError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", studentId)
    .eq("role", "student")
    .maybeSingle();
  if (studentError || !student) redirect("/admin/students?result=error");

  const { error } = await supabase.from("student_private_details").upsert({
    student_id: studentId,
    age,
    lesson_note: lessonNote,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "student_id" });
  revalidatePath("/admin/students");
  redirect(`/admin/students?result=${error ? "error" : "details-updated"}`);
}

export async function createStudentInvite(
  _previousState: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const emailValue = String(formData.get("email") ?? "").trim().toLowerCase();
  const email = emailValue;
  if (!name || name.length > 120) {
    return { message: "수강생 이름을 1~120자로 입력해 주세요.", url: null, tone: "error" };
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { message: "수강생 이메일 주소를 확인해 주세요.", url: null, tone: "error" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: "인증 설정이 아직 완료되지 않았습니다.", url: null, tone: "error" };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { message: "다시 로그인해 주세요.", url: null, tone: "error" };
  const { data: existingStudent, error: existingStudentError } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existingStudentError) {
    return { message: "이메일 중복을 확인하지 못했습니다. 다시 시도해 주세요.", url: null, tone: "error" };
  }
  if (existingStudent) {
    return { message: "이미 등록된 수강생 이메일입니다.", url: null, tone: "error" };
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const { error } = await supabase.from("invites").insert({
    token_hash: tokenHash,
    created_by: user.id,
    student_name: name,
    email,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  if (error) {
    return {
      message: error.code === "23505" ? "이 이메일의 수강생 계정이나 초대가 이미 있습니다." : "초대 링크를 만들지 못했습니다. 데이터베이스 마이그레이션을 확인해 주세요.",
      url: null,
      tone: "error",
    };
  }
  revalidatePath("/admin/students");
  return {
    message: "초대 링크를 7일 동안 사용할 수 있습니다. 학생에게 직접 전달해 주세요.",
    url: new URL(`/invite/${token}`, getSiteUrl()).toString(),
    tone: "success",
  };
}
