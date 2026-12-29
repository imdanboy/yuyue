"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSeoulDateKey, getSeoulTimeKey, isDateKey, shiftDateKey } from "@/lib/slots";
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
  revalidatePath("/request");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  return { message: "수업 신청을 보냈어요. 선생님 승인 후 예약이 확정됩니다.", tone: "success" };
}

export async function createMonthlyLessonRequests(
  _previousState: LessonRequestActionState,
  formData: FormData,
): Promise<LessonRequestActionState> {
  const startDate = String(formData.get("startDate") ?? "");
  const time = String(formData.get("time") ?? "");
  const today = getSeoulDateKey();
  if (
    !isDateKey(startDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    startDate < today || startDate.slice(0, 7) !== today.slice(0, 7)
  ) {
    return { message: "첫 수업 날짜는 이번 달 안에서 선택해 주세요.", tone: "error" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: "로그인 상태를 확인해 주세요.", tone: "error" };

  const [year, month] = startDate.split("-").map(Number);
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const dates: string[] = [];
  for (let date = startDate; date <= monthEnd; date = shiftDateKey(date, 7)) dates.push(date);

  const [{ data: weeklyRows, error: weeklyError }, { data: overrideRows, error: overrideError }] = await Promise.all([
    supabase.from("weekly_availability").select("weekday, is_open, opens_at, closes_at"),
    supabase.from("date_availability_overrides").select("service_date, is_open, opens_at, closes_at").in("service_date", dates),
  ]);
  if (weeklyError || overrideError || weeklyRows?.length !== 7) {
    return { message: "운영시간을 확인하지 못해 일괄 신청을 보낼 수 없어요.", tone: "error" };
  }

  const weeklyByDay = new Map(weeklyRows.map((row) => [row.weekday, row]));
  const overrideByDate = new Map((overrideRows ?? []).map((row) => [row.service_date, row]));
  const startMinutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const availableDates = dates.filter((date) => {
    if (date === getSeoulDateKey() && time <= getSeoulTimeKey()) return false;
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const hours = overrideByDate.get(date) ?? weeklyByDay.get(weekday);
    if (!hours?.is_open || !hours.opens_at || !hours.closes_at) return false;
    const opensAt = Number(hours.opens_at.slice(0, 2)) * 60 + Number(hours.opens_at.slice(3, 5));
    const closesAt = Number(hours.closes_at.slice(0, 2)) * 60 + Number(hours.closes_at.slice(3, 5));
    return startMinutes >= opensAt && startMinutes <= closesAt - 60;
  });

  if (!availableDates.length) {
    return { message: "이번 달에 신청 가능한 날짜가 없어요. 운영시간과 첫 수업 날짜를 확인해 주세요.", tone: "error" };
  }

  let submittedCount = 0;
  let skippedCount = dates.length - availableDates.length;
  let otherFailureCount = 0;
  for (const date of availableDates) {
    const startsAt = new Date(`${date}T${time}:00+09:00`);
    const { error } = await supabase.rpc("submit_lesson_request", { p_starts_at: startsAt.toISOString() });
    if (!error) {
      submittedCount += 1;
    } else if (
      error.message.includes("duplicate_lesson_request") ||
      error.message.includes("student_already_booked_time_conflict") ||
      error.message.includes("request_outside_availability") ||
      error.message.includes("request_must_be_in_future")
    ) {
      skippedCount += 1;
    } else {
      otherFailureCount += 1;
    }
  }

  revalidatePath("/");
  revalidatePath("/request");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  if (!submittedCount) {
    if (otherFailureCount) {
      return { message: "일괄 신청 처리 중 오류가 생겼어요. 내 예약에서 신청 여부를 확인한 뒤 다시 시도해 주세요.", tone: "error" };
    }
    return { message: "신청 가능한 날짜에 요청을 보내지 못했어요. 이미 신청한 시간인지 확인해 주세요.", tone: "error" };
  }
  const totalCount = dates.length;
  const summary = `이번 달 ${totalCount}회 중 ${submittedCount}회 신청을 보냈어요.`;
  const skippedMessage = skippedCount ? ` 운영시간이 아니거나 이미 신청한 ${skippedCount}회는 제외했어요.` : "";
  const failureMessage = otherFailureCount ? ` ${otherFailureCount}회는 처리하지 못했어요.` : "";
  return {
    message: `${summary}${skippedMessage}${failureMessage} 각 수업은 선생님 승인 후 확정됩니다.`,
    tone: "success",
  };
}

export async function withdrawLessonRequest(formData: FormData) {
  const requestId = String(formData.get("requestId") ?? "");
  const returnTo = formData.get("returnTo") === "/me/reservations/list" ? "/me/reservations/list" : "/me/reservations";
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    redirect(`${returnTo}?requestResult=error`);
  }

  const { error } = await supabase.rpc("cancel_lesson_request", { p_request_id: requestId });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  redirect(`${returnTo}?requestResult=${error ? "error" : "withdrawn"}`);
}

export async function cancelMyBooking(formData: FormData) {
  const bookingId = String(formData.get("bookingId") ?? "");
  const returnTo = formData.get("returnTo") === "/me/reservations/list" ? "/me/reservations/list" : "/me/reservations";
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(bookingId)) redirect(`${returnTo}?result=error`);

  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: bookingId });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/me/reservations/list");
  revalidatePath("/admin");
  redirect(`${returnTo}?result=${error ? bookingError(error) : "cancelled"}`);
}
