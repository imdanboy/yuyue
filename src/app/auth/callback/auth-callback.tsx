"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  code?: string;
  inviteCode?: string;
  tokenHash?: string;
  type?: string;
  authError?: string;
};

export function AuthCallback({ code, inviteCode, tokenHash, type, authError }: Props) {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function completeSignIn() {
      const supabase = createSupabaseBrowserClient({ detectSessionInUrl: false });
      if (!supabase) {
        router.replace("/login?error=setup");
        return;
      }

      if (authError) {
        router.replace(inviteCode ? "/login?error=invite" : "/login?error=link");
        return;
      }

      if (tokenHash && type === "invite") {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
        if (error) {
          router.replace("/login?error=invite");
          return;
        }
      } else {
        const hash = new URLSearchParams(window.location.hash.slice(1));
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");

        if (accessToken && refreshToken) {
          if (!inviteCode || hash.get("type") !== "invite") {
            router.replace("/login?error=link");
            return;
          }

          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
          const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (error) {
            router.replace("/login?error=link");
            return;
          }
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            router.replace("/login?error=link");
            return;
          }
        } else {
          router.replace("/login?error=link");
          return;
        }
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        await supabase.auth.signOut();
        router.replace("/login?error=link");
        return;
      }

      if (inviteCode) {
        const { data: existingProfile, error: profileLookupError } = await supabase
          .from("profiles")
          .select("id")
          .eq("id", user.id)
          .maybeSingle();

        if (profileLookupError) {
          await supabase.auth.signOut();
          router.replace("/login?error=invite");
          return;
        }

        if (!existingProfile) {
          const { error } = await supabase.rpc("accept_invite", { p_code: inviteCode });
          if (error) {
            await supabase.auth.signOut();
            router.replace("/login?error=invite");
            return;
          }
        }
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        router.replace("/login?error=not-member");
        return;
      }

      router.replace("/");
      router.refresh();
    }

    void completeSignIn();
  }, [authError, code, inviteCode, router, tokenHash, type]);

  return <p className="intro-copy" role="status">인증 정보를 확인하고 있습니다…</p>;
}
