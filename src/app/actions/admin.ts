"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { InviteActionState } from "@/app/admin/students/invite-form";
import { getSiteUrl } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function adminError(error: { message: string }) {
  if (error.message.includes("slot_time_conflict")) return "overlap";
  if (error.message.includes("slot_must_be_in_future")) return "past";
  if (error.message.includes("slot_already_started")) return "started";
  if (error.message.includes("booking_not_pending")) return "not-pending";
  if (error.message.includes("booking_not_found")) return "not-found";
  return "error";
}

export async function createSlot(formData: FormData) {
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const duration = Number(formData.get("duration") ?? 60);
  const capacity = Number(formData.get("capacity") ?? 1);
  const approvalMode = String(formData.get("approvalMode") ?? "instant");
  const note = String(formData.get("note") ?? "").trim();
  const supabase = await createSupabaseServerClient();

  if (
    !supabase || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    ![15, 30, 45, 60, 90, 120, 180, 240].includes(duration) ||
    ![1, 2, 3].includes(capacity) || !["instant", "approval"].includes(approvalMode) || note.length > 500
  ) redirect("/admin/slots?result=invalid");

  const startsAt = new Date(`${date}T${time}:00+09:00`);
  const [year, month, day] = date.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(startsAt.getTime()) || calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day
  ) redirect("/admin/slots?result=invalid");

  const { error } = await supabase.rpc("create_slot", {
    p_starts_at: startsAt.toISOString(),
    p_duration_min: duration,
    p_capacity: capacity,
    p_approval_mode: approvalMode,
    p_note: note,
  });
  revalidatePath("/");
  revalidatePath("/admin/slots");
  redirect(`/admin/slots?result=${error ? adminError(error) : "created"}`);
}

export async function setSlotStatus(formData: FormData) {
  const slotId = String(formData.get("slotId") ?? "");
  const status = String(formData.get("status") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(slotId) || !["open", "closed"].includes(status)) {
    redirect("/admin/slots?result=invalid");
  }

  const { error } = await supabase.rpc("set_slot_status", { p_slot_id: slotId, p_status: status });
  revalidatePath("/");
  revalidatePath("/admin/slots");
  redirect(`/admin/slots?result=${error ? adminError(error) : "updated"}`);
}

export async function resolveBooking(formData: FormData) {
  const bookingId = String(formData.get("bookingId") ?? "");
  const status = String(formData.get("status") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(bookingId) || !["confirmed", "cancelled"].includes(status)) {
    redirect("/admin?result=invalid");
  }

  const { error } = await supabase.rpc("resolve_booking", { p_booking_id: bookingId, p_status: status });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/admin");
  redirect(`/admin?result=${error ? adminError(error) : status === "confirmed" ? "approved" : "cancelled"}`);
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

export async function createStudentInvite(
  _previousState: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  const emailValue = String(formData.get("email") ?? "").trim().toLowerCase();
  const email = emailValue || null;
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { message: "이메일 주소를 확인해 주세요.", url: null };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: "인증 설정이 아직 완료되지 않았습니다.", url: null };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { message: "다시 로그인해 주세요.", url: null };

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const { error } = await supabase.from("invites").insert({
    token_hash: tokenHash,
    created_by: user.id,
    email,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  if (error) return { message: "초대 링크를 만들지 못했습니다. 권한과 데이터베이스 마이그레이션을 확인해 주세요.", url: null };
  revalidatePath("/admin/students");
  return {
    message: "초대 링크를 7일 동안 사용할 수 있습니다. 학생에게 직접 전달해 주세요.",
    url: new URL(`/invite/${token}`, getSiteUrl()).toString(),
  };
}
