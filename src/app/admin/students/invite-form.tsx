"use client";

import { useActionState } from "react";
import { createStudentInvite } from "@/app/actions/admin";

export type InviteActionState = {
  message: string;
  url: string | null;
};

const initialState: InviteActionState = { message: "", url: null };

export function InviteForm() {
  const [state, action, pending] = useActionState(createStudentInvite, initialState);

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
        <p className="invite-link-wrap"><a href={state.url}>{state.url}</a></p>
      ) : null}
    </form>
  );
}
