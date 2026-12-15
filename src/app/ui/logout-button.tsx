import { signOut } from "@/app/actions/auth";
import { SubmitButton } from "@/app/ui/submit-button";

export function LogoutButton({ className = "secondary-button" }: { className?: string }) {
  return (
    <form action={signOut}>
      <SubmitButton className={className} pendingText="로그아웃 중…">
        로그아웃
      </SubmitButton>
    </form>
  );
}
