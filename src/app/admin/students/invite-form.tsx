"use client";

import { useActionState, useState } from "react";
import { createStudentInvite } from "@/app/actions/admin";

export type InviteActionState = {
  message: string;
  url: string | null;
};

const initialState: InviteActionState = { message: "", url: null };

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
      <label htmlFor="invite-email">이메일 제한 (선택)</label>
      <div className="inline-form-row">
        <input id="invite-email" name="email" type="email" placeholder="비워두면 누구나 수락 가능" />
        <button className="primary-button" type="submit" disabled={pending} aria-busy={pending}>
          {pending ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 만드는 중…</> : "초대 링크 만들기"}
        </button>
      </div>
      <p className="form-hint">링크는 7일간 유효하며, 이메일 발송 없이 직접 전달합니다.</p>
      {state.message ? <p className="form-message success" role="status">{state.message}</p> : null}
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
