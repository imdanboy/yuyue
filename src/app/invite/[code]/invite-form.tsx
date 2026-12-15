"use client";

import { useState, useTransition, type FormEvent } from "react";
import { prepareInviteLogin } from "@/app/actions/auth";

export function InviteForm({ code }: { code: string }) {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState(null);
    const emailValue = new FormData(event.currentTarget).get("email");
    const email = typeof emailValue === "string" ? emailValue.trim().toLowerCase() : "";

    startTransition(async () => {
      setState(await prepareInviteLogin(code, email));
    });
  }

  return (
    <form className="auth-form" onSubmit={submit} onChange={() => setState(null)}>
      <label htmlFor="invite-email">초대를 받을 이메일</label>
      <input
        id="invite-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="name@example.com"
        required
        maxLength={254}
      />
      <button className="primary-link auth-submit" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 보내는 중…</> : "이메일 인증 링크 받기"}
      </button>
      {state && <p className={state.ok ? "form-message success" : "form-message error"} role="status">{state.message}</p>}
    </form>
  );
}
