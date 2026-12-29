import { resolveBooking } from "@/app/actions/admin";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { LogoutButton } from "@/app/ui/logout-button";
import { NavigationLink } from "@/app/ui/navigation-link";
import { SubmitButton } from "@/app/ui/submit-button";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

type SearchParams = { result?: string };

const bookingMessages: Record<string, string> = {
  approved: "기존 예약을 승인했습니다.",
  cancelled: "예약을 취소했습니다.",
  started: "이미 시작한 수업은 승인할 수 없습니다.",
  "not-pending": "승인 대기 중인 예약이 아닙니다.",
  "not-found": "예약을 찾을 수 없습니다.",
  error: "요청을 처리하지 못했습니다.",
};

export default async function AdminClassesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { supabase } = await requireActiveAdmin();
  const [{ data: bookings, error }, params] = await Promise.all([
    supabase.from("bookings").select("id, slot_id, user_id, status, created_at").in("status", ["pending", "confirmed"]).order("created_at", { ascending: true }),
    searchParams,
  ]);
  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  const userIds = [...new Set((bookings ?? []).map((booking) => booking.user_id))];
  const [slotResult, profileResult] = await Promise.all([
    slotIds.length
      ? supabase.from("slots").select("id, starts_at, duration_min, capacity, source").in("id", slotIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? supabase.from("profiles").select("id, name").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  let slotRows = slotResult.data ?? [];
  if (slotResult.error && slotIds.length) {
    const { data: legacySlots } = await supabase.from("slots").select("id, starts_at, duration_min, capacity").in("id", slotIds);
    slotRows = (legacySlots ?? []).map((slot) => ({ ...slot, source: "legacy" }));
  }
  const slotById = new Map(slotRows.map((slot) => [slot.id, slot]));
  const nameById = new Map((profileResult.data ?? []).map((student) => [student.id, student.name]));
  const countBySlot = new Map<string, number>();
  for (const booking of bookings ?? []) {
    countBySlot.set(booking.slot_id, (countBySlot.get(booking.slot_id) ?? 0) + 1);
  }
  const orderedBookings = [...(bookings ?? [])].sort((left, right) =>
    (slotById.get(left.slot_id)?.starts_at ?? "").localeCompare(slotById.get(right.slot_id)?.starts_at ?? ""),
  );
  const bookingsByDate = new Map<string, typeof orderedBookings>();
  for (const booking of orderedBookings) {
    const slot = slotById.get(booking.slot_id);
    if (!slot) continue;
    const dateKey = getSeoulDateKeyForInstant(slot.starts_at);
    bookingsByDate.set(dateKey, [...(bookingsByDate.get(dateKey) ?? []), booking]);
  }
  const result = params.result ? bookingMessages[params.result] : undefined;
  const isError = Boolean(result && params.result !== "approved" && params.result !== "cancelled");

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div><p className="eyebrow">BOOKED LESSONS</p><h1>수업 목록</h1><p className="intro-copy">예약된 수업과 참여 학생을 확인하고 관리합니다.</p></div>
        <div className="admin-header-actions">
          <NavigationLink className="secondary-button" href="/admin" pendingLabel="예약 달력 여는 중…">달력으로</NavigationLink>
          <LogoutButton className="secondary-button page-logout" />
        </div>
      </div>
      <AppNavigation role="admin" active="bookings" />
      {result ? <p className={`result-message ${isError ? "error" : ""}`} role={isError ? "alert" : "status"}>{result}</p> : null}
      {error ? <p className="schedule-message error" role="alert">수업 목록을 불러오지 못했습니다.</p> : null}

      <section className="admin-card" aria-labelledby="classes-title">
        <div className="admin-card-heading"><h2 id="classes-title">예약된 수업</h2></div>
        {bookingsByDate.size ? (
          <div className="booking-days">
            {[...bookingsByDate].map(([dateKey, dateBookings]) => (
              <section className="booking-day" key={dateKey} aria-label={formatSlotDate(dateKey)}>
                <h3>{formatSlotDate(dateKey)}</h3>
                <ul className="admin-list">
                  {dateBookings.map((booking) => {
                    const slot = slotById.get(booking.slot_id);
                    if (!slot) return null;
                    return (
                      <li className="admin-list-item" key={booking.id}>
                        <div>
                          <strong>{formatSlotTime(slot.starts_at)}</strong>
                          <p>{nameById.get(booking.user_id) || "이름 미등록"}{slot.source === "request" ? ` · 그룹 ${countBySlot.get(slot.id) ?? 1}명` : ` · 정원 ${slot.capacity}명`}</p>
                        </div>
                        <div className="reservation-actions">
                          <span className={`status-pill status-${booking.status}`}>{booking.status === "pending" ? "기존 신청 대기" : "확정"}</span>
                          {booking.status === "pending" ? (
                            <form action={resolveBooking} className="inline-form-row">
                              <input type="hidden" name="bookingId" value={booking.id} />
                              <input type="hidden" name="returnTo" value="/admin/classes" />
                              <SubmitButton className="text-button" pendingText="처리 중…" name="status" value="confirmed">승인</SubmitButton>
                              <ConfirmSubmitButton
                                className="text-button danger-text"
                                pendingText="취소 중…"
                                confirmPrompt="기존 예약을 취소할까요?"
                                confirmLabel="취소 확인"
                                name="status"
                                value="cancelled"
                              >취소</ConfirmSubmitButton>
                            </form>
                          ) : (
                            <form action={resolveBooking}>
                              <input type="hidden" name="bookingId" value={booking.id} />
                              <input type="hidden" name="returnTo" value="/admin/classes" />
                              <ConfirmSubmitButton
                                className="text-button danger-text"
                                pendingText="취소 중…"
                                confirmPrompt="예약을 취소할까요?"
                                confirmLabel="취소 확인"
                                name="status"
                                value="cancelled"
                              >취소</ConfirmSubmitButton>
                            </form>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : <p className="schedule-message">예약된 수업이 없습니다. <NavigationLink href="/admin" pendingLabel="예약 달력 여는 중…">달력</NavigationLink>에서 일정을 확인해 주세요.</p>}
      </section>
    </section>
  );
}
