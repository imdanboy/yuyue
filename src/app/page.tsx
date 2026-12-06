import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile) redirect("/login?error=not-member");

  return (
    <section className="welcome-card" aria-labelledby="welcome-title">
      <p className="eyebrow">{profile.role === "admin" ? "TUTOR SPACE" : "YOUR LESSON, YOUR PACE"}</p>
      <h1 id="welcome-title">안녕하세요{profile.name ? `, ${profile.name}` : ""}.</h1>
      <p className="intro-copy">로그인되었습니다. 수업 시간표는 다음 작업에서 연결할 예정입니다.</p>
      <form action={signOut}>
        <button className="primary-link auth-submit signout-button" type="submit">로그아웃</button>
      </form>
      <div className="welcome-decoration" aria-hidden="true">
        <span>学习</span>
        <span>慢慢来</span>
      </div>
    </section>
  );
}
