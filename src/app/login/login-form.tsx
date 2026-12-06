"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSiteUrl } from "@/lib/supabase/config";

export function LoginForm() {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(null);
    const email = new FormData(event.currentTarget).get("email");

    startTransition(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setState({ ok: false, message: "인증 설정이 아직 완료되지 않았습니다." });
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: typeof email === "string" ? email.trim().toLowerCase() : "",
        options: {
          shouldCreateUser: false,
          emailRedirectTo: new URL("/auth/callback", getSiteUrl()).toString(),
        },
      });

      setState(error
        ? { ok: false, message: "로그인 링크를 보내지 못했습니다. 초대받은 이메일인지 확인하거나 잠시 후 다시 시도해 주세요." }
        : { ok: true, message: "가입된 수강생 계정이면 로그인 링크를 이메일로 보냈습니다." });
    });
  }

  return (
    <form className="auth-form" onSubmit={submit} onChange={() => setState(null)}>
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
        {pending ? "보내는 중…" : "로그인 링크 받기"}
      </button>
      {state && <p className={state.ok ? "form-message success" : "form-message error"} role="status">{state.message}</p>}
    </form>
  );
}
