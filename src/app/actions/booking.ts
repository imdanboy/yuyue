"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getWeekDateKeys, getWeekStartKey } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function bookingError(error: { message: string }) {
  if (error.message.includes("slot_full")) return "full";
  if (error.message.includes("already_booked")) return "already-booked";
  if (error.message.includes("slot_unavailable")) return "unavailable";
  if (error.message.includes("cancellation_deadline_passed")) return "deadline";
  if (error.message.includes("booking_already_cancelled")) return "already-cancelled";
  return "error";
}

export async function bookSlot(formData: FormData) {
  const slotId = String(formData.get("slotId") ?? "");
  const returnDay = String(formData.get("returnDay") ?? "");
  const weekStart = getWeekStartKey(returnDay);
  const returnPath = getWeekDateKeys(weekStart).includes(returnDay)
    ? `/?week=${weekStart}&day=${returnDay}`
    : "/";
  const redirectWithResult = (result: string) =>
    `${returnPath}${returnPath.includes("?") ? "&" : "?"}booking=${result}`;
  const supabase = await createSupabaseServerClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(slotId)) redirect(redirectWithResult("error"));

  const { error } = await supabase.rpc("book_slot", { p_slot_id: slotId });
  revalidatePath("/");
  revalidatePath("/me/reservations");
  revalidatePath("/admin");
  redirect(redirectWithResult(error ? bookingError(error) : "created"));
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
