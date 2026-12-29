import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !profile || profile.status !== "active") redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");
  if (profile.role === "student") redirect("/me/reservations");
  redirect("/login?error=not-member");
}
