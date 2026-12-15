import type { Metadata } from "next";
import { InviteForm } from "./invite-form";
import { NavigationLink } from "@/app/ui/navigation-link";

export const metadata: Metadata = {
  title: "초대 수락",
};

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  return (
    <section className="login-card" aria-labelledby="invite-title">
      <NavigationLink className="back-link" href="/login" pendingLabel="로그인 화면 여는 중…">
        <span aria-hidden="true">←</span> 로그인으로
      </NavigationLink>
      <p className="eyebrow">INVITATION</p>
      <h1 id="invite-title">초대 수락</h1>
      <p className="intro-copy">초대를 받을 이메일 주소를 입력하면 인증 링크를 보내드립니다.</p>
      <InviteForm code={code} />
      <p className="help-copy">초대 링크는 한 번만 사용할 수 있습니다. 링크가 만료되었다면 원장님께 새 링크를 요청해 주세요.</p>
    </section>
  );
}
