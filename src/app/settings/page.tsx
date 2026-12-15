import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotificationSettings } from "@/app/settings/notification-settings";
import { AppNavigation } from "@/app/ui/app-navigation";
import { LogoutButton } from "@/app/ui/logout-button";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "알림 설정" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile || profile.status !== "active") redirect("/login?error=not-member");
  if (profile.role !== "student") redirect("/admin");

  return (
    <section className="schedule-page admin-page student-page">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">SETTINGS</p>
          <h1>알림 설정</h1>
          <p className="intro-copy">이 기기에서 수업 알림을 받을지 선택하세요.</p>
        </div>
      </div>
      <AppNavigation role="student" active="settings" />
      <section className="admin-card notification-settings-card" aria-labelledby="push-settings-title">
        <div className="admin-card-heading">
          <div>
            <p className="eyebrow">WEB PUSH</p>
            <h2 id="push-settings-title">수업 푸시 알림</h2>
          </div>
        </div>
        <p className="settings-description">
          예약 확정·취소와 확정된 수업의 24시간 전 및 1시간 전 알림을 보냅니다.
          알림은 이 기기에서 직접 허용해야 하며, 원할 때 해제할 수 있습니다.
        </p>
        <NotificationSettings publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </section>
      <section className="admin-card account-card" aria-labelledby="account-title">
        <div className="admin-card-heading">
          <div>
            <p className="eyebrow">ACCOUNT</p>
            <h2 id="account-title">계정</h2>
          </div>
        </div>
        <p className="settings-description">이 기기에서 yuyue 계정 연결을 종료합니다.</p>
        <LogoutButton className="secondary-button account-logout" />
      </section>
    </section>
  );
}
