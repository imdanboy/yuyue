"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const EMAIL_CODE_LENGTH = 8;
const LOGIN_EMAIL_SESSION_KEY = "yuyue.login.email";
const LOGIN_CODE_STEP_SESSION_KEY = "yuyue.login.code-step";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let savedEmail: string | null = null;
    let savedCodeStep: string | null = null;
    try {
      savedEmail = window.sessionStorage.getItem(LOGIN_EMAIL_SESSION_KEY);
      savedCodeStep = window.sessionStorage.getItem(LOGIN_CODE_STEP_SESSION_KEY);
    } catch {
      // Private browsing settings may disable sessionStorage; login still works without it.
    }

    queueMicrotask(() => {
      if (savedEmail) setEmail(savedEmail);
      if (savedEmail && savedCodeStep === "true") setCodeSent(true);
      setRestoring(false);
    });
  }, []);

  function sendCode(targetEmail: string, successMessage: string) {
    startTransition(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setState({ ok: false, message: "인증 설정이 아직 완료되지 않았습니다." });
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { shouldCreateUser: false },
      });

      if (error) {
        setState({ ok: false, message: "로그인 코드를 보내지 못했습니다. 초대받은 이메일인지 확인하고 잠시 후 다시 시도해 주세요." });
        return;
      }

      setEmail(targetEmail);
      setCodeSent(true);
      try {
        window.sessionStorage.setItem(LOGIN_EMAIL_SESSION_KEY, targetEmail);
        window.sessionStorage.setItem(LOGIN_CODE_STEP_SESSION_KEY, "true");
      } catch {
        // Login does not depend on sessionStorage being available.
      }
      setState({ ok: true, message: successMessage });
    });
  }

  function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(null);
    const formEmail = new FormData(event.currentTarget).get("email");
    const normalizedEmail = typeof formEmail === "string" ? formEmail.trim().toLowerCase() : "";

    if (!normalizedEmail) {
      setState({ ok: false, message: "이메일 주소를 확인해 주세요." });
      return;
    }

    sendCode(normalizedEmail, "이메일로 받은 8자리 코드를 이 앱에 입력해 주세요.");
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
        setState({ ok: false, message: "인증 설정이 아직 완료되지 않았습니다." });
        return;
      }

      const { error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });

      if (error) {
        setState({ ok: false, message: "코드가 올바르지 않거나 만료되었습니다. 새 코드를 요청해 주세요." });
        return;
      }

      // The one-time code stays in the input only and is never persisted by the app.
      form.reset();
      try {
        window.sessionStorage.removeItem(LOGIN_EMAIL_SESSION_KEY);
        window.sessionStorage.removeItem(LOGIN_CODE_STEP_SESSION_KEY);
      } catch {
        // The authenticated session is independent of sessionStorage.
      }
      router.replace("/");
      router.refresh();
    });
  }

  function changeEmail() {
    setCodeSent(false);
    setState(null);
    try {
      window.sessionStorage.removeItem(LOGIN_CODE_STEP_SESSION_KEY);
    } catch {
      // Login does not depend on sessionStorage being available.
    }
  }

  if (restoring) {
    return <p className="form-message" role="status">로그인 화면을 준비하고 있습니다…</p>;
  }

  return (
    <>
      {codeSent ? (
        <form className="auth-form" onSubmit={verifyCode} onChange={() => setState(null)}>
          <p className="intro-copy">
            <strong>{email}</strong>로 보낸 코드 8자리를 입력해 주세요. 메일의 링크를 여는 대신 코드를 이 앱에 입력하면 바로 로그인됩니다.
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
            placeholder="12345678"
            enterKeyHint="done"
            autoCapitalize="off"
            spellCheck={false}
            autoFocus
            required
          />
          <button className="primary-link auth-submit" type="submit" disabled={pending} aria-busy={pending}>
            {pending ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 확인 중…</> : "로그인"}
          </button>
          <button
            className="auth-secondary"
            type="button"
            onClick={() => sendCode(email, "새 로그인 코드를 보냈습니다. 이메일을 확인해 주세요.")}
            disabled={pending}
          >
            코드 다시 받기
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
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
          />
          <button className="primary-link auth-submit" type="submit" disabled={pending} aria-busy={pending}>
            {pending ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 보내는 중…</> : "로그인 코드 받기"}
          </button>
        </form>
      )}
      {state && <p className={state.ok ? "form-message success" : "form-message error"} role="status">{state.message}</p>}
    </>
  );
}
