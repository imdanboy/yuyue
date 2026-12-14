"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const EMAIL_CODE_LENGTH = 8;

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(null);
    const formEmail = new FormData(event.currentTarget).get("email");
    const normalizedEmail = typeof formEmail === "string" ? formEmail.trim().toLowerCase() : "";

    if (!normalizedEmail) {
      setState({ ok: false, message: "이메일 주소를 확인해 주세요." });
      return;
    }

    startTransition(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setState({ ok: false, message: "인증 설정이 아직 완료되지 않았습니다." });
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: false },
      });

      if (error) {
        setState({ ok: false, message: "로그인 코드를 보내지 못했습니다. 초대받은 이메일인지 확인하고 잠시 후 다시 시도해 주세요." });
        return;
      }

      setEmail(normalizedEmail);
      setCodeSent(true);
      setState({ ok: true, message: "이메일로 받은 8자리 코드를 이 앱에 입력해 주세요." });
    });
  }

  function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(null);

    const form = event.currentTarget;
    const formCode = new FormData(form).get("code");
    const code = typeof formCode === "string" ? formCode.trim() : "";

    if (!new RegExp(`^\\d{${EMAIL_CODE_LENGTH}}$`).test(code)) {
      setState({ ok: false, message: "이메일에 표시된 8자리 코드를 입력해 주세요." });
      return;
    }

    startTransition(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        form.reset();
        setState({ ok: false, message: "인증 설정이 아직 완료되지 않았습니다." });
        return;
      }

      const { error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });

      // The one-time code is submitted directly to Supabase and never retained in app state.
      form.reset();

      if (error) {
        setState({ ok: false, message: "코드가 올바르지 않거나 만료되었습니다. 새 코드를 요청해 주세요." });
        return;
      }

      router.replace("/");
      router.refresh();
    });
  }

  function changeEmail() {
    setCodeSent(false);
    setState(null);
  }

  return (
    <>
      {codeSent ? (
        <form className="auth-form" onSubmit={verifyCode} onChange={() => setState(null)}>
          <p className="intro-copy">
            입력한 이메일 주소로 코드를 보냈습니다. 메일의 링크를 여는 대신, 코드를 이 앱에 입력해 주세요.
          </p>
          <label htmlFor="login-code">8자리 로그인 코드</label>
          <input
            id="login-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern={`[0-9]{${EMAIL_CODE_LENGTH}}`}
            maxLength={EMAIL_CODE_LENGTH}
            autoFocus
            required
          />
          <button className="primary-link auth-submit" type="submit" disabled={pending}>
            {pending ? "확인 중…" : "로그인"}
          </button>
          <button className="auth-secondary" type="button" onClick={changeEmail} disabled={pending}>
            이메일 주소 변경
          </button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={requestCode} onChange={() => setState(null)}>
          <label htmlFor="login-email">초대받은 이메일</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            required
            maxLength={254}
          />
          <button className="primary-link auth-submit" type="submit" disabled={pending}>
            {pending ? "보내는 중…" : "로그인 코드 받기"}
          </button>
        </form>
      )}
      {state && <p className={state.ok ? "form-message success" : "form-message error"} role="status">{state.message}</p>}
    </>
  );
}
