"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/supabase/config";

export type AuthActionState = {
  ok: boolean;
  message: string;
};

function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export async function prepareInviteLogin(code: string, emailInput: string): Promise<AuthActionState> {
  const email = normalizeEmail(emailInput);
  const admin = createSupabaseAdmin();

  if (!email) return { ok: false, message: "이메일 주소를 확인해 주세요." };
  if (!admin) return { ok: false, message: "인증 설정이 아직 완료되지 않았습니다." };
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(code)) {
    return { ok: false, message: "초대 링크가 올바르지 않거나 만료되었습니다. 원장님께 새 링크를 요청해 주세요." };
  }

  const tokenHash = createHash("sha256").update(code, "utf8").digest("hex");
  const { data: reserved, error: reserveError } = await admin.rpc("reserve_invite_for_email", {
    p_token_hash: tokenHash,
    p_email: email,
  });

  if (reserveError || !reserved) {
    return { ok: false, message: "초대 링크가 올바르지 않거나 만료되었습니다. 원장님께 새 링크를 요청해 주세요." };
  }

  const callbackUrl = new URL("/auth/callback", getSiteUrl());
  callbackUrl.searchParams.set("invite_code", code);

  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { yuyue_invite_code: code },
    redirectTo: callbackUrl.toString(),
  });

  if (inviteError) {
    if (inviteError.code === "email_address_not_authorized") {
      return { ok: false, message: "현재 Supabase 기본 메일 발송은 프로젝트 팀 이메일만 지원합니다. 학생 이메일 발송에는 SMTP 설정이 필요합니다." };
    }
    if (inviteError.code === "over_email_send_rate_limit") {
      return { ok: false, message: "이메일 발송 한도에 도달했습니다. 잠시 기다리거나 SMTP를 설정해 주세요." };
    }
    if (inviteError.code === "email_exists") {
      return { ok: false, message: "이 이메일의 계정이 이미 확인되었습니다. 새 초대 대신 로그인 링크를 요청해 주세요." };
    }
    return { ok: false, message: "초대 이메일을 보내지 못했습니다. Supabase Auth 로그에서 오류를 확인해 주세요." };
  }

  return { ok: true, message: "초대 이메일을 보냈습니다. 메일의 초대 수락 링크를 열어 주세요." };
}

export async function signOut() {
  const { createSupabaseServerClient } = await import("@/lib/supabase/server");
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
