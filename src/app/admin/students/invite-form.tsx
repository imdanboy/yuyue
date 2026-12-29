"use client";

import { useActionState, useState } from "react";
import { createStudentInvite } from "@/app/actions/admin";

export type InviteActionState = {
  message: string;
  url: string | null;
  tone: "success" | "error";
};

const initialState: InviteActionState = { message: "", url: null, tone: "success" };

export function InviteForm() {
  const [state, action, pending] = useActionState(createStudentInvite, initialState);
  const [copyResult, setCopyResult] = useState<{ url: string; message: string } | null>(null);

  async function copyInviteLink() {
    if (!state.url) return;
    try {
      await navigator.clipboard.writeText(state.url);
      setCopyResult({ url: state.url, message: "초대 링크를 복사했어요." });
    } catch {
      setCopyResult({ url: state.url, message: "링크를 길게 눌러 복사해 주세요." });
    }
  }

  return (
    <form className="admin-form invite-form" action={action}>
      <label htmlFor="invite-name">수강생 이름</label>
      <input id="invite-name" name="name" type="text" maxLength={120} autoComplete="name" required />
      <label htmlFor="invite-email">수강생 이메일</label>
      <div className="inline-form-row">
        <input id="invite-email" name="email" type="email" maxLength={254} autoComplete="email" required />
        <button className="primary-button" type="submit" disabled={pending} aria-busy={pending}>
          {pending ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 만드는 중…</> : "초대 링크 만들기"}
        </button>
      </div>
      <p className="form-hint">링크는 입력한 이메일 계정에만 연결되며 7일간 유효합니다. 이메일 발송 없이 직접 전달합니다.</p>
      {state.message ? <p className={`form-message ${state.tone}`} role={state.tone === "error" ? "alert" : "status"}>{state.message}</p> : null}
      {state.url ? (
        <div className="invite-link-result">
          <p className="invite-link-wrap"><a href={state.url}>{state.url}</a></p>
          <button className="secondary-button invite-copy-button" type="button" onClick={copyInviteLink}>링크 복사</button>
          {copyResult?.url === state.url ? <p className="form-hint" role="status">{copyResult.message}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
