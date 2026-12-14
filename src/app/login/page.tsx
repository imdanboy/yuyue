import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "로그인",
};

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  setup: "인증 설정이 완료되지 않았습니다. 원장님께 문의해 주세요.",
  link: "이메일 인증이 만료되었거나 이미 사용되었습니다. 로그인 코드를 다시 요청해 주세요.",
  invite: "초대 링크가 만료되었거나 이미 사용되었습니다. 원장님께 새 링크를 요청해 주세요.",
  "not-member": "활성 수강생 계정이 아닙니다. 초대 링크를 확인하거나 원장님께 문의해 주세요.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <section className="login-card" aria-labelledby="login-title">
      <Link className="back-link" href="/">
        <span aria-hidden="true">←</span> 홈으로
      </Link>
      <p className="eyebrow">INVITED STUDENTS ONLY</p>
      <h1 id="login-title">로그인</h1>
      <p className="intro-copy">
        이 서비스는 초대를 받은 수강생만 이용할 수 있습니다.
      </p>
      {error && errorMessages[error] && <p className="form-message error" role="alert">{errorMessages[error]}</p>}
      <LoginForm />
      <p className="help-copy">아직 계정이 없으신가요? 원장님이 보내드린 초대 링크를 열어 주세요.</p>
    </section>
  );
}
