"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type LessonRequestActionState = { message: string; tone: "success" | "error" };

function bookingError(error: { message: string }) {
  if (error.message.includes("slot_full")) return "full";
  if (error.message.includes("already_booked")) return "already-booked";
  if (error.message.includes("slot_unavailable")) return "unavailable";
  if (error.message.includes("cancellation_deadline_passed")) return "deadline";
  if (error.message.includes("booking_already_cancelled")) return "already-cancelled";
  return "error";
}

export async function createLessonRequest(
  _previousState: LessonRequestActionState,
  formData: FormData,
): Promise<LessonRequestActionState> {
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { message: "날짜와 시간을 확인해 주세요.", tone: "error" };
  }

  const startsAt = new Date(`${date}T${time}:00+09:00`);
  const [year, month, day] = date.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(startsAt.getTime()) || calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day
  ) {
    return { message: "날짜와 시간을 확인해 주세요.", tone: "error" };
  }

  const { error } = await supabase.rpc("submit_lesson_request", { p_starts_at: startsAt.toISOString() });
  if (error) {
    if (error.message.includes("request_must_be_in_future")) {
      return { message: "미래 날짜와 시간을 선택해 주세요.", tone: "error" };
    }
    if (error.message.includes("request_outside_availability")) {
      return { message: "선택한 시간은 수업 가능 시간이 아니에요.", tone: "error" };
    }
    if (error.message.includes("duplicate_lesson_request")) {
      return { message: "이미 같은 시간에 신청했어요.", tone: "error" };
    }
    if (error.message.includes("student_already_booked_time_conflict")) {
      return { message: "이미 예약된 수업과 시간이 겹쳐 신청할 수 없어요.", tone: "error" };
    }
    return { message: "신청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.", tone: "error" };
  }

  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/admin");
  return { message: "수업 신청을 보냈어요. 선생님 승인 후 예약이 확정됩니다.", tone: "success" };
}

export async function withdrawLessonRequest(formData: FormData) {
  const requestId = String(formData.get("requestId") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    redirect("/me/reservations?requestResult=error");
  }

  const { error } = await supabase.rpc("cancel_lesson_request", { p_request_id: requestId });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/admin");
  redirect(`/me/reservations?requestResult=${error ? "error" : "withdrawn"}`);
}

export async function cancelMyBooking(formData: FormData) {
  const bookingId = String(formData.get("bookingId") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(bookingId)) redirect("/me/reservations?result=error");

  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: bookingId });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/admin");
  redirect(`/me/reservations?result=${error ? bookingError(error) : "cancelled"}`);
}
