import type { Metadata } from "next";
import { AuthCallback } from "./auth-callback";

export const metadata: Metadata = {
  title: "이메일 확인",
};

export const dynamic = "force-dynamic";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{
    code?: string;
    invite_code?: string;
    token_hash?: string;
    type?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;

  return (
    <section className="login-card" aria-labelledby="callback-title">
      <p className="eyebrow">EMAIL VERIFICATION</p>
      <h1 id="callback-title">이메일 확인</h1>
      <AuthCallback
        code={params.code}
        inviteCode={params.invite_code}
        tokenHash={params.token_hash}
        type={params.type}
        authError={params.error}
      />
    </section>
  );
}
