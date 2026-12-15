import { redirect } from "next/navigation";
import { cancelMyBooking } from "@/app/actions/booking";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { NavigationLink } from "@/app/ui/navigation-link";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ result?: string }> };

const messages: Record<string, string> = {
  cancelled: "예약을 취소했습니다.",
  deadline: "수업 시작 24시간 전까지만 앱에서 취소할 수 있습니다. 원장님께 문의해 주세요.",
  "already-cancelled": "이미 취소된 예약입니다.",
  error: "예약을 취소하지 못했습니다. 다시 시도해 주세요.",
};

export default async function MyReservationsPage({ searchParams }: PageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: bookings, error }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("bookings").select("id, slot_id, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);
  if (!profile) redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");

  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  const { data: slots } = slotIds.length
    ? await supabase.from("slots").select("id, starts_at, duration_min, capacity, note").in("id", slotIds)
    : { data: [] };
  const slotById = new Map((slots ?? []).map((slot) => [slot.id, slot]));
  const { result } = await searchParams;
  const now = new Date().getTime();
  const upcoming = (bookings ?? []).filter((booking) => {
    const slot = slotById.get(booking.slot_id);
    return booking.status !== "cancelled" && slot && new Date(slot.starts_at).getTime() >= now;
  }).sort((a, b) => {
    const aTime = slotById.get(a.slot_id)?.starts_at ?? "";
    const bTime = slotById.get(b.slot_id)?.starts_at ?? "";
    return aTime.localeCompare(bTime);
  });
  const past = (bookings ?? []).filter((booking) => {
    const slot = slotById.get(booking.slot_id);
    return booking.status !== "cancelled" && (!slot || new Date(slot.starts_at).getTime() < now);
  });
  const cancelled = (bookings ?? []).filter((booking) => booking.status === "cancelled");
  const renderBooking = (booking: NonNullable<typeof bookings>[number]) => {
    const slot = slotById.get(booking.slot_id);
    if (!slot) return null;
    const canCancel = booking.status !== "cancelled" && new Date(slot.starts_at).getTime() >= now + 24 * 60 * 60 * 1000;
    const dateKey = getSeoulDateKeyForInstant(slot.starts_at);
    return (
      <li className="admin-list-item reservation-item" key={booking.id}>
        <div>
          <strong>{formatSlotDate(dateKey)} · {formatSlotTime(slot.starts_at)}</strong>
          <p>{slot.duration_min}분 수업{slot.note ? ` · ${slot.note}` : ""}</p>
        </div>
        <div className="reservation-actions">
          <span className={`status-pill status-${booking.status}`}>
            {booking.status === "confirmed" ? "예약 확정" : booking.status === "pending" ? "승인 대기" : "취소됨"}
          </span>
          {canCancel ? (
            <form action={cancelMyBooking}>
              <input type="hidden" name="bookingId" value={booking.id} />
              <ConfirmSubmitButton
                className="text-button danger-text"
                pendingText="취소 중…"
                confirmPrompt="예약을 취소할까요?"
                confirmLabel="취소 확인"
              >
                취소
              </ConfirmSubmitButton>
            </form>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <section className="schedule-page admin-page student-page">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">MY LESSONS</p>
          <h1>내 예약</h1>
          <p className="intro-copy">다가오는 수업과 예약 기록을 확인하세요.</p>
        </div>
      </div>
      <AppNavigation role="student" active="reservations" />
      {result && messages[result] ? <p className="result-message" role="status">{messages[result]}</p> : null}
      {error ? <p className="schedule-message error" role="alert">예약을 불러오지 못했습니다.</p> : null}
      <section className="admin-card" aria-labelledby="upcoming-title">
        <div className="admin-card-heading"><div><p className="eyebrow">UPCOMING</p><h2 id="upcoming-title">다가오는 예약</h2></div></div>
        {upcoming.length ? <ul className="admin-list">{upcoming.map(renderBooking)}</ul> : <p className="schedule-message">다가오는 예약이 없습니다. <NavigationLink href="/" pendingLabel="시간표 불러오는 중…">시간표</NavigationLink>에서 수업을 예약해 보세요.</p>}
      </section>
      {cancelled.length ? (
        <section className="admin-card" aria-labelledby="cancelled-title">
          <div className="admin-card-heading"><div><p className="eyebrow">CANCELLED</p><h2 id="cancelled-title">취소된 예약</h2></div></div>
          <ul className="admin-list">{cancelled.map(renderBooking)}</ul>
        </section>
      ) : null}
      {past.length ? (
        <section className="admin-card" aria-labelledby="history-title">
          <div className="admin-card-heading"><div><p className="eyebrow">HISTORY</p><h2 id="history-title">지난 예약</h2></div></div>
          <ul className="admin-list">{past.map(renderBooking)}</ul>
        </section>
      ) : null}
    </section>
  );
}
