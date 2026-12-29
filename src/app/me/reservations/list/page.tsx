import { redirect } from "next/navigation";
import { cancelMyBooking, withdrawLessonRequest } from "@/app/actions/booking";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { NavigationLink } from "@/app/ui/navigation-link";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ result?: string; requestResult?: string }> };

const messages: Record<string, string> = {
  cancelled: "예약을 취소했습니다.",
  deadline: "수업 시작 24시간 전까지만 앱에서 취소할 수 있습니다. 선생님께 문의해 주세요.",
  "already-cancelled": "이미 취소된 예약입니다.",
  error: "예약을 취소하지 못했습니다. 다시 시도해 주세요.",
};

const requestMessages: Record<string, string> = {
  withdrawn: "대기 중인 신청을 철회했습니다.",
  error: "신청을 철회하지 못했습니다. 다시 시도해 주세요.",
};

export default async function MyReservationListPage({ searchParams }: PageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: bookings, error }, { data: requests, error: requestsError }, params] = await Promise.all([
    supabase.from("profiles").select("role, status").eq("id", user.id).maybeSingle(),
    supabase.from("bookings").select("id, slot_id, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("lesson_requests").select("id, starts_at, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    searchParams,
  ]);
  if (!profile || profile.status !== "active") redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");

  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  let slotRows: Array<{ id: string; starts_at: string; duration_min: number; capacity: number | null; note: string; source: string }> = [];
  if (slotIds.length) {
    const resultWithSource = await supabase.from("slots").select("id, starts_at, duration_min, capacity, note, source").in("id", slotIds);
    if (resultWithSource.error) {
      const { data: legacySlots } = await supabase.from("slots").select("id, starts_at, duration_min, capacity, note").in("id", slotIds);
      slotRows = (legacySlots ?? []).map((slot) => ({ ...slot, source: "legacy" }));
    } else {
      slotRows = resultWithSource.data ?? [];
    }
  }

  const slotById = new Map(slotRows.map((slot) => [slot.id, slot]));
  const now = new Date().getTime();
  const pendingRequests = (requests ?? []).filter((request) => request.status === "pending");
  const requestHistory = (requests ?? []).filter((request) => request.status === "rejected" || request.status === "cancelled");
  const upcoming = (bookings ?? []).filter((booking) => {
    const slot = slotById.get(booking.slot_id);
    return booking.status !== "cancelled" && slot && new Date(slot.starts_at).getTime() >= now;
  }).sort((left, right) => (slotById.get(left.slot_id)?.starts_at ?? "").localeCompare(slotById.get(right.slot_id)?.starts_at ?? ""));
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
          <p>{slot.duration_min}분 수업{slot.source === "request" ? " · 그룹 수업" : ""}{slot.note ? ` · ${slot.note}` : ""}</p>
        </div>
        <div className="reservation-actions">
          <span className={`status-pill status-${booking.status}`}>
            {booking.status === "confirmed" ? "예약 확정" : booking.status === "pending" ? "승인 대기" : "취소됨"}
          </span>
          {canCancel ? (
            <form action={cancelMyBooking}>
              <input type="hidden" name="bookingId" value={booking.id} />
              <input type="hidden" name="returnTo" value="/me/reservations/list" />
              <ConfirmSubmitButton
                className="text-button danger-text"
                pendingText="취소 중…"
                confirmPrompt="예약을 취소할까요?"
                confirmLabel="취소 확인"
              >취소</ConfirmSubmitButton>
            </form>
          ) : null}
        </div>
      </li>
    );
  };

  const { result, requestResult } = params;
  const historyCount = cancelled.length + past.length + requestHistory.length;

  return (
    <section className="schedule-page admin-page student-page">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">MY LESSONS</p>
          <h1>내 수업 목록</h1>
          <p className="intro-copy">다가오는 예약과 대기 신청을 확인하고 관리하세요.</p>
        </div>
        <NavigationLink className="secondary-button" href="/me/reservations" pendingLabel="달력 여는 중…">달력으로</NavigationLink>
      </div>
      <AppNavigation role="student" active="reservations" />
      {result && messages[result] ? <p className="result-message" role="status">{messages[result]}</p> : null}
      {requestResult && requestMessages[requestResult] ? <p className="result-message" role="status">{requestMessages[requestResult]}</p> : null}
      {error || requestsError ? <p className="schedule-message error" role="alert">예약과 신청을 불러오지 못했습니다.</p> : null}

      <section className="admin-card" aria-labelledby="pending-requests-title">
        <div className="admin-card-heading"><h2 id="pending-requests-title">승인 대기 신청</h2></div>
        {pendingRequests.length ? (
          <ul className="admin-list">
            {pendingRequests.map((request) => (
              <li className="admin-list-item reservation-item" key={request.id}>
                <div>
                  <strong>{formatSlotDate(getSeoulDateKeyForInstant(request.starts_at))} · {formatSlotTime(request.starts_at)}</strong>
                  <p>60분 수업을 신청했어요.</p>
                </div>
                <div className="reservation-actions">
                  <span className="status-pill status-pending">승인 대기</span>
                  <form action={withdrawLessonRequest}>
                    <input type="hidden" name="requestId" value={request.id} />
                    <input type="hidden" name="returnTo" value="/me/reservations/list" />
                    <ConfirmSubmitButton
                      className="text-button danger-text"
                      pendingText="철회 중…"
                      confirmPrompt="이 신청을 철회할까요?"
                      confirmLabel="철회 확인"
                    >철회</ConfirmSubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="schedule-message">대기 중인 신청이 없어요. <NavigationLink href="/me/reservations" pendingLabel="달력 여는 중…">달력</NavigationLink>에서 날짜를 골라 신청할 수 있습니다.</p>}
      </section>

      <section className="admin-card" aria-labelledby="upcoming-title">
        <div className="admin-card-heading"><h2 id="upcoming-title">다가오는 예약</h2></div>
        {upcoming.length ? <ul className="admin-list">{upcoming.map(renderBooking)}</ul> : <p className="schedule-message">다가오는 예약이 없습니다. <NavigationLink href="/request" pendingLabel="일괄 신청 화면 여는 중…">이번 달 일괄 신청</NavigationLink>도 확인해 보세요.</p>}
      </section>

      {historyCount ? (
        <details className="admin-card past-slots reservation-history">
          <summary className="admin-card-heading">
            <strong>예약 내역</strong>
            <span>{historyCount}건 <span aria-hidden="true">⌄</span></span>
          </summary>
          {requestHistory.length ? (
            <section aria-labelledby="request-history-title">
              <h3 id="request-history-title">취소·거절된 신청</h3>
              <ul className="admin-list">
                {requestHistory.map((request) => (
                  <li className="admin-list-item reservation-item" key={request.id}>
                    <div><strong>{formatSlotDate(getSeoulDateKeyForInstant(request.starts_at))} · {formatSlotTime(request.starts_at)}</strong><p>60분 수업 신청</p></div>
                    <span className={`status-pill status-${request.status}`}>{request.status === "rejected" ? "거절됨" : "철회됨"}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {cancelled.length ? (
            <section aria-labelledby="cancelled-title">
              <h3 id="cancelled-title">취소된 예약</h3>
              <ul className="admin-list">{cancelled.map(renderBooking)}</ul>
            </section>
          ) : null}
          {past.length ? (
            <section aria-labelledby="history-title">
              <h3 id="history-title">지난 예약</h3>
              <ul className="admin-list">{past.map(renderBooking)}</ul>
            </section>
          ) : null}
        </details>
      ) : null}
    </section>
  );
}
