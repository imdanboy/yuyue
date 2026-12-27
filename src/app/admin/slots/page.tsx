import { createSlot, setSlotStatus } from "@/app/actions/admin";
import { AppNavigation } from "@/app/ui/app-navigation";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { formatSlotDate, formatSlotTime, getSeoulDateKeyForInstant } from "@/lib/slots";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  created: "수업 슬롯을 만들었습니다.",
  updated: "슬롯 상태를 변경했습니다.",
  overlap: "다른 슬롯과 시간이 겹칩니다.",
  past: "미래 시간을 선택해 주세요.",
  invalid: "입력값을 확인해 주세요.",
  error: "슬롯을 저장하지 못했습니다.",
};

export default async function AdminSlotsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { supabase } = await requireActiveAdmin();
  const [{ data: slots, error }, { result }] = await Promise.all([
    supabase.from("slots").select("id, starts_at, duration_min, capacity, approval_mode, status, note").order("starts_at", { ascending: true }),
    searchParams,
  ]);
  const now = new Date().getTime();
  const upcomingSlots = (slots ?? [])
    .filter((slot) => new Date(slot.starts_at).getTime() >= now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const pastSlots = (slots ?? [])
    .filter((slot) => new Date(slot.starts_at).getTime() < now)
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const renderSlot = (slot: NonNullable<typeof slots>[number]) => (
    <li className="admin-list-item" key={slot.id}>
      <div>
        <strong>{formatSlotDate(getSeoulDateKeyForInstant(slot.starts_at))} · {formatSlotTime(slot.starts_at)}</strong>
        <p>{slot.duration_min}분 · 정원 {slot.capacity}명 · {slot.approval_mode === "instant" ? "즉시 확정" : "선생님 승인"}{slot.note ? ` · ${slot.note}` : ""}</p>
      </div>
      <div className="reservation-actions">
        <span className={`status-pill ${slot.status === "open" ? "status-confirmed" : "status-cancelled"}`}>{slot.status === "open" ? "예약 열림" : "마감"}</span>
        <form action={setSlotStatus}>
          <input type="hidden" name="slotId" value={slot.id} />
          <SubmitButton className="text-button" pendingText="변경 중…" name="status" value={slot.status === "open" ? "closed" : "open"}>
            {slot.status === "open" ? "마감하기" : "다시 열기"}
          </SubmitButton>
        </form>
      </div>
    </li>
  );

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div><p className="eyebrow">SCHEDULE SETTINGS</p><h1>슬롯 관리</h1><p className="intro-copy">개별 수업 시간을 만들고 예약을 열거나 마감합니다.</p></div>
        <LogoutButton className="secondary-button page-logout" />
      </div>
      <AppNavigation role="admin" active="slots" />
      {result && messages[result] ? <p className={`result-message ${result === "overlap" || result === "past" || result === "invalid" || result === "error" ? "error" : ""}`} role="status">{messages[result]}</p> : null}
      <section className="admin-card" aria-labelledby="create-slot-title">
        <div className="admin-card-heading"><div><p className="eyebrow">NEW LESSON</p><h2 id="create-slot-title">새 슬롯 만들기</h2></div></div>
        <form className="admin-form slot-create-form" action={createSlot}>
          <label>날짜<input required type="date" name="date" /></label>
          <label>시작 시간 (한국 시간)<input required type="time" name="time" /></label>
          <label>수업 길이<select name="duration" defaultValue="60">{[15, 30, 45, 60, 90, 120, 180, 240].map((value) => <option key={value} value={value}>{value}분</option>)}</select></label>
          <label>정원<select name="capacity" defaultValue="1"><option value="1">1명</option><option value="2">2명</option><option value="3">3명</option></select></label>
          <label>예약 확정 방식<select name="approvalMode" defaultValue="instant"><option value="instant">즉시 확정</option><option value="approval">선생님 승인</option></select></label>
          <label className="wide-field">메모 (선택)<input type="text" name="note" maxLength={500} /></label>
          <SubmitButton className="primary-button" pendingText="만드는 중…">슬롯 만들기</SubmitButton>
        </form>
      </section>
      <section className="admin-card" aria-labelledby="upcoming-slots-title">
        <div className="admin-card-heading"><div><p className="eyebrow">UPCOMING</p><h2 id="upcoming-slots-title">다가오는 수업</h2></div></div>
        {error ? <p className="schedule-message error" role="alert">슬롯을 불러오지 못했습니다.</p> : upcomingSlots.length ? (
          <ul className="admin-list">{upcomingSlots.map(renderSlot)}</ul>
        ) : <p className="schedule-message">예정된 수업이 없습니다. 위에서 새 수업 시간을 만들어 주세요.</p>}
      </section>
      {pastSlots.length ? (
        <details className="admin-card past-slots">
          <summary className="admin-card-heading">
            <span><span className="eyebrow">HISTORY</span><strong>지난 수업 {pastSlots.length}개</strong></span>
            <span aria-hidden="true">⌄</span>
          </summary>
          <ul className="admin-list">{pastSlots.map(renderSlot)}</ul>
        </details>
      ) : null}
    </section>
  );
}
