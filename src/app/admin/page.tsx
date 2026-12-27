import { resolveBooking, resolveLessonRequest } from "@/app/actions/admin";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

type SearchParams = { result?: string; requestResult?: string; approved?: string };

const bookingMessages: Record<string, string> = {
  approved: "기존 예약을 승인했습니다.",
  cancelled: "예약을 취소했습니다.",
  started: "이미 시작한 수업은 승인할 수 없습니다.",
  "not-pending": "승인 대기 중인 예약이 아닙니다.",
  "not-found": "예약을 찾을 수 없습니다.",
  error: "요청을 처리하지 못했습니다.",
};

const requestMessages: Record<string, string> = {
  rejected: "신청을 거절했습니다.",
  "request-conflict": "이미 승인된 수업과 시간이 겹쳐 승인할 수 없습니다. 다른 신청을 선택해 주세요.",
  "request-hours-changed": "운영시간이 바뀌어 이 신청을 승인할 수 없습니다.",
  "request-started": "이미 시작한 수업 신청입니다.",
  "request-not-pending": "대기 중인 신청이 아닙니다.",
  invalid: "신청을 처리하지 못했습니다.",
  error: "신청을 처리하지 못했습니다.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { supabase } = await requireActiveAdmin();
  const [{ data: requests, error: requestsError }, { data: bookings, error: bookingsError }, params] = await Promise.all([
    supabase.from("lesson_requests").select("id, user_id, starts_at, created_at").eq("status", "pending").order("created_at", { ascending: true }),
    supabase.from("bookings").select("id, slot_id, user_id, status, created_at").in("status", ["pending", "confirmed"]).order("created_at", { ascending: true }),
    searchParams,
  ]);
  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  const userIds = [...new Set([
    ...(bookings ?? []).map((booking) => booking.user_id),
    ...(requests ?? []).map((request) => request.user_id),
  ])];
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
    const { data: legacySlots } = await supabase
      .from("slots")
      .select("id, starts_at, duration_min, capacity")
      .in("id", slotIds);
    slotRows = (legacySlots ?? []).map((slot) => ({ ...slot, source: "legacy" }));
  }
  const slotById = new Map(slotRows.map((slot) => [slot.id, slot]));
  const nameById = new Map((profileResult.data ?? []).map((student) => [student.id, student.name]));
  const activeCountBySlot = new Map<string, number>();
  for (const booking of bookings ?? []) {
    activeCountBySlot.set(booking.slot_id, (activeCountBySlot.get(booking.slot_id) ?? 0) + 1);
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

  const orderedRequests = [...(requests ?? [])].sort((left, right) =>
    left.starts_at.localeCompare(right.starts_at) || left.created_at.localeCompare(right.created_at),
  );
  const requestsByStart = new Map<string, typeof orderedRequests>();
  for (const request of orderedRequests) {
    requestsByStart.set(request.starts_at, [...(requestsByStart.get(request.starts_at) ?? []), request]);
  }

  const pendingCount = orderedRequests.length + (bookings ?? []).filter((booking) => booking.status === "pending").length;
  const bookingResult = params.result ? bookingMessages[params.result] : undefined;
  const requestResult = params.requestResult ? requestMessages[params.requestResult] : undefined;
  const requestSuccess = params.requestResult === "approved"
    ? `${params.approved ?? "신청"}명 신청을 승인했습니다.`
    : requestResult;
  const requestIsError = Boolean(requestSuccess && params.requestResult !== "rejected" && params.requestResult !== "approved");

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div><h1>예약 관리</h1></div>
        <LogoutButton className="secondary-button page-logout" />
      </div>
      <AppNavigation role="admin" active="bookings" />
      {bookingResult ? <p className="result-message" role="status">{bookingResult}</p> : null}
      {requestSuccess ? <p className={`result-message ${requestIsError ? "error" : ""}`} role={requestIsError ? "alert" : "status"}>{requestSuccess}</p> : null}
      {requestsError || bookingsError ? <p className="schedule-message error" role="alert">신청 또는 예약을 불러오지 못했습니다.</p> : null}

      <section className="admin-card" aria-labelledby="requests-title">
        <div className="admin-card-heading">
          <h2 id="requests-title">새 수업 신청</h2>
          {pendingCount ? <span className="pending-count-badge">대기 {pendingCount}건</span> : null}
        </div>
        {requestsByStart.size ? (
          <div className="lesson-request-groups">
            {[...requestsByStart].map(([startsAt, timeRequests]) => (
              <section className="lesson-request-group" key={startsAt} aria-label={`${formatSlotDate(getSeoulDateKeyForInstant(startsAt))} ${formatSlotTime(startsAt)} 신청`}>
                <div className="lesson-request-group-heading">
                  <div>
                    <h3>{formatSlotDate(getSeoulDateKeyForInstant(startsAt))} · {formatSlotTime(startsAt)}</h3>
                    <span>60분 · 같은 시간 신청 {timeRequests.length}명</span>
                  </div>
                  {timeRequests.length > 1 ? (
                    <form action={resolveLessonRequest}>
                      <input type="hidden" name="requestId" value={timeRequests[0].id} />
                      <SubmitButton className="primary-button group-approve-button" pendingText="승인 중…" name="decision" value="approve_all">
                        모두 승인
                      </SubmitButton>
                    </form>
                  ) : null}
                </div>
                <ol className="lesson-request-list">
                  {timeRequests.map((request, index) => (
                    <li className="lesson-request-item" key={request.id}>
                      <div className="lesson-request-student">
                        <span className="request-order">{index + 1}</span>
                        <div>
                          <strong>{nameById.get(request.user_id) || "이름 미등록"}</strong>
                          <span>신청 {new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" }).format(new Date(request.created_at))}</span>
                        </div>
                      </div>
                      <div className="reservation-actions">
                        <form action={resolveLessonRequest}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <SubmitButton className="text-button" pendingText="승인 중…" name="decision" value="approve">승인</SubmitButton>
                          <ConfirmSubmitButton
                            className="text-button danger-text"
                            pendingText="거절 중…"
                            confirmPrompt="이 신청을 거절할까요?"
                            confirmLabel="거절 확인"
                            name="decision"
                            value="reject"
                          >거절</ConfirmSubmitButton>
                        </form>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : <p className="schedule-message">대기 중인 신청이 없습니다.</p>}
      </section>

      <section className="admin-card" aria-labelledby="bookings-title">
        <div className="admin-card-heading"><h2 id="bookings-title">확정된 수업</h2></div>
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
                          <p>{nameById.get(booking.user_id) || "이름 미등록"}{slot.source === "request" ? ` · 그룹 ${activeCountBySlot.get(slot.id) ?? 1}명` : ` · 정원 ${slot.capacity}명`}</p>
                        </div>
                        <div className="reservation-actions">
                          <span className={`status-pill status-${booking.status}`}>{booking.status === "pending" ? "기존 신청 대기" : "확정"}</span>
                          {booking.status === "pending" ? (
                            <form action={resolveBooking} className="inline-form-row">
                              <input type="hidden" name="bookingId" value={booking.id} />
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
        ) : <p className="schedule-message">확정된 수업이 없습니다.</p>}
      </section>
    </section>
  );
}
