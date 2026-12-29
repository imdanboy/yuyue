import { saveStudentPrivateDetails, setStudentStatus } from "@/app/actions/admin";
import { InviteForm } from "@/app/admin/students/invite-form";
import { AppNavigation } from "@/app/ui/app-navigation";
import { ConfirmSubmitButton } from "@/app/ui/confirm-submit-button";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

const resultMessages: Record<string, string> = {
  updated: "수강생 상태를 변경했습니다.",
  "details-updated": "수강생 추가 정보를 저장했습니다.",
  "details-invalid": "나이는 1~120 사이로, 메모는 1,000자 이내로 입력해 주세요.",
  error: "요청을 처리하지 못했습니다.",
};

export default async function AdminStudentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { supabase } = await requireActiveAdmin();
  const [{ data: students, error }, { result }] = await Promise.all([
    supabase.from("profiles").select("id, name, email, status, created_at").eq("role", "student").order("created_at", { ascending: false }),
    searchParams,
  ]);
  const studentIds = (students ?? []).map((student) => student.id);
  const { data: privateDetails, error: detailsError } = studentIds.length
    ? await supabase.from("student_private_details").select("student_id, age, lesson_note").in("student_id", studentIds)
    : { data: [], error: null };
  const detailsByStudentId = new Map((privateDetails ?? []).map((details) => [details.student_id, details]));
  const resultMessage = result ? resultMessages[result] : undefined;
  const isResultError = result === "error" || result === "details-invalid";

  return (
    <section className="schedule-page admin-page">
      <div className="schedule-heading">
        <div><p className="eyebrow">STUDENT ACCESS</p><h1>수강생 관리</h1><p className="intro-copy">초대 링크를 발급하고 계정 접근을 관리합니다.</p></div>
        <LogoutButton className="secondary-button page-logout" />
      </div>
      <AppNavigation role="admin" active="students" />
      {resultMessage ? <p className={`result-message ${isResultError ? "error" : ""}`} role={isResultError ? "alert" : "status"}>{resultMessage}</p> : null}
      <section className="admin-card" aria-labelledby="invite-title">
        <div className="admin-card-heading"><div><p className="eyebrow">INVITATIONS</p><h2 id="invite-title">수강생 초대</h2></div></div>
        <InviteForm />
      </section>
      <section className="admin-card" aria-labelledby="students-title">
        <div className="admin-card-heading"><div><p className="eyebrow">MEMBERS</p><h2 id="students-title">수강생 목록</h2></div></div>
        {error ? <p className="schedule-message error" role="alert">수강생을 불러오지 못했습니다.</p> : students?.length ? (
          <ul className="admin-list">
            {students.map((student) => (
              <li className="admin-list-item student-admin-item" key={student.id}>
                <div className="student-admin-main">
                  <div className="student-admin-info">
                    <strong>{student.name}</strong>
                    <p className="student-admin-email">{student.email}</p>
                    <p>가입 {new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" }).format(new Date(student.created_at))}</p>
                    {detailsByStudentId.get(student.id)?.age ? <p>나이 {detailsByStudentId.get(student.id)?.age}세</p> : null}
                    {detailsByStudentId.get(student.id)?.lesson_note ? <p className="student-admin-note">{detailsByStudentId.get(student.id)?.lesson_note}</p> : null}
                  </div>
                  <div className="student-admin-actions">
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
                </div>
                <details className="student-private-details">
                  <summary>{detailsByStudentId.get(student.id)?.age || detailsByStudentId.get(student.id)?.lesson_note ? "추가 정보 수정" : "나이·메모 입력 (선택)"}</summary>
                  {detailsError ? <p className="form-message error" role="alert">추가 정보를 불러오지 못했습니다.</p> : (
                    <form className="admin-form student-private-form" action={saveStudentPrivateDetails}>
                      <input type="hidden" name="studentId" value={student.id} />
                      <label>나이 (선택)
                        <input type="number" name="age" min={1} max={120} step={1} defaultValue={detailsByStudentId.get(student.id)?.age ?? ""} />
                      </label>
                      <label>수업·연락 메모 (선택)
                        <textarea name="lessonNote" maxLength={1000} rows={3} defaultValue={detailsByStudentId.get(student.id)?.lesson_note ?? ""} />
                      </label>
                      <p className="form-hint">선생님에게만 보입니다. 수업·연락 운영에 필요한 비민감 내용만 적어 주세요. 건강·진단 정보는 입력하지 마세요.</p>
                      <SubmitButton className="primary-button" pendingText="저장 중…">추가 정보 저장</SubmitButton>
                    </form>
                  )}
                </details>
              </li>
            ))}
          </ul>
        ) : <p className="schedule-message">아직 수강생이 없습니다.</p>}
      </section>
    </section>
  );
}
