import { resolveBooking } from "@/app/actions/admin";
import { NavigationLink } from "@/app/ui/navigation-link";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  approved: "예약을 승인했습니다.",
  cancelled: "예약을 취소했습니다.",
  started: "이미 시작한 수업은 승인할 수 없습니다.",
  "not-pending": "승인 대기 중인 예약이 아닙니다.",
  "not-found": "예약을 찾을 수 없습니다.",
  error: "요청을 처리하지 못했습니다.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { supabase, profile } = await requireActiveAdmin();
  const { data: bookings, error } = await supabase
    .from("bookings")
    .select("id, slot_id, user_id, status, created_at")
    .in("status", ["pending", "confirmed"])
    .order("created_at", { ascending: true });
  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  const userIds = [...new Set((bookings ?? []).map((booking) => booking.user_id))];
  const [slotResult, profileResult] = await Promise.all([
    slotIds.length ? supabase.from("slots").select("id, starts_at, duration_min, capacity").in("id", slotIds) : Promise.resolve({ data: [] }),
    userIds.length ? supabase.from("profiles").select("id, name").in("id", userIds) : Promise.resolve({ data: [] }),
  ]);
  const slotById = new Map((slotResult.data ?? []).map((slot) => [slot.id, slot]));
  const nameById = new Map((profileResult.data ?? []).map((student) => [student.id, student.name]));
  const pendingCount = (bookings ?? []).filter((booking) => booking.status === "pending").length;
  const { result } = await searchParams;

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">TUTOR SPACE</p>
          <h1>안녕하세요{profile.name ? `, ${profile.name}` : ""}.</h1>
          <p className="intro-copy">예약과 수업 일정을 관리하세요.</p>
        </div>
        <div className="admin-nav">
          <NavigationLink className="secondary-button button-link" href="/admin/slots">슬롯 관리</NavigationLink>
          <NavigationLink className="secondary-button button-link" href="/admin/students">수강생</NavigationLink>
          <LogoutButton />
        </div>
      </div>
      {result && messages[result] ? <p className="result-message" role="status">{messages[result]}</p> : null}
      {error ? <p className="schedule-message error" role="alert">예약을 불러오지 못했습니다. M2 마이그레이션 적용 여부를 확인해 주세요.</p> : null}
      <section className="admin-card" aria-labelledby="bookings-title">
        <div className="admin-card-heading">
          <div><p className="eyebrow">BOOKINGS · {pendingCount} PENDING</p><h2 id="bookings-title">예약 목록</h2></div>
        </div>
        {bookings?.length ? (
          <ul className="admin-list">
            {bookings.map((booking) => {
              const slot = slotById.get(booking.slot_id);
              if (!slot) return null;
              const dateKey = getSeoulDateKeyForInstant(slot.starts_at);
              return (
                <li className="admin-list-item" key={booking.id}>
                  <div>
                    <strong>{formatSlotDate(dateKey)} · {formatSlotTime(slot.starts_at)}</strong>
                    <p>{nameById.get(booking.user_id) || "이름 미등록"} · 정원 {slot.capacity}명</p>
                  </div>
                  <div className="reservation-actions">
                    <span className={`status-pill status-${booking.status}`}>{booking.status === "pending" ? "승인 대기" : "확정"}</span>
                    {booking.status === "pending" ? (
                      <form action={resolveBooking} className="inline-form-row">
                        <input type="hidden" name="bookingId" value={booking.id} />
                        <SubmitButton className="text-button" pendingText="처리 중…" name="status" value="confirmed">승인</SubmitButton>
                        <SubmitButton className="text-button danger-text" pendingText="처리 중…" name="status" value="cancelled">취소</SubmitButton>
                      </form>
                    ) : (
                      <form action={resolveBooking}>
                        <input type="hidden" name="bookingId" value={booking.id} />
                        <SubmitButton className="text-button danger-text" pendingText="취소 중…" name="status" value="cancelled">취소</SubmitButton>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="schedule-message">아직 예약이 없습니다.</p>}
      </section>
    </section>
  );
}
