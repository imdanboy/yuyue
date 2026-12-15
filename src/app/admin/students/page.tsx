import { setStudentStatus } from "@/app/actions/admin";
import { InviteForm } from "@/app/admin/students/invite-form";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { supabase } = await requireActiveAdmin();
  const [{ data: students, error }, { result }] = await Promise.all([
    supabase.from("profiles").select("id, name, status, created_at").eq("role", "student").order("created_at", { ascending: false }),
    searchParams,
  ]);

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div><p className="eyebrow">STUDENT ACCESS</p><h1>수강생 관리</h1><p className="intro-copy">초대 링크를 발급하고 계정 접근을 관리합니다.</p></div>
        <LogoutButton className="secondary-button page-logout" />
      </div>
      <AppNavigation role="admin" active="students" />
      {result === "updated" ? <p className="result-message" role="status">수강생 상태를 변경했습니다.</p> : null}
      {result && result !== "updated" ? <p className="result-message error" role="alert">요청을 처리하지 못했습니다.</p> : null}
      <section className="admin-card" aria-labelledby="invite-title">
        <div className="admin-card-heading"><div><p className="eyebrow">INVITATIONS</p><h2 id="invite-title">수강생 초대</h2></div></div>
        <InviteForm />
      </section>
      <section className="admin-card" aria-labelledby="students-title">
        <div className="admin-card-heading"><div><p className="eyebrow">MEMBERS</p><h2 id="students-title">수강생 목록</h2></div></div>
        {error ? <p className="schedule-message error" role="alert">수강생을 불러오지 못했습니다.</p> : students?.length ? (
          <ul className="admin-list">
            {students.map((student) => (
              <li className="admin-list-item" key={student.id}>
                <div><strong>{student.name || "이름 미등록"}</strong><p>가입 {new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" }).format(new Date(student.created_at))}</p></div>
                <div className="reservation-actions">
                  <span className={`status-pill ${student.status === "active" ? "status-confirmed" : "status-cancelled"}`}>{student.status === "active" ? "이용 중" : "정지됨"}</span>
                  <form action={setStudentStatus}>
                    <input type="hidden" name="studentId" value={student.id} />
                     {student.status === "active" ? (
                       <ConfirmSubmitButton
                         className="text-button danger-text"
                         pendingText="정지 중…"
                         confirmPrompt="수강생을 정지할까요?"
                         confirmLabel="정지 확인"
                         name="status"
                         value="suspended"
                       >정지</ConfirmSubmitButton>
                     ) : (
                       <SubmitButton className="text-button" pendingText="변경 중…" name="status" value="active">
                         재활성화
                       </SubmitButton>
                     )}
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="schedule-message">아직 수강생이 없습니다.</p>}
      </section>
    </section>
  );
}
