import { NavigationLink } from "@/app/ui/navigation-link";

type StudentPage = "request" | "reservations" | "settings";
type AdminPage = "bookings" | "slots" | "students";

const studentItems: Array<{
  id: StudentPage;
  href: string;
  label: string;
  pendingLabel: string;
  icon: "calendar" | "book" | "bell" | "users" | "settings";
}> = [
  { id: "reservations", href: "/me/reservations", label: "내 예약", pendingLabel: "예약 불러오는 중…", icon: "book" },
  { id: "request", href: "/request", label: "일괄 신청", pendingLabel: "일괄 신청 화면 불러오는 중…", icon: "calendar" },
  { id: "settings", href: "/settings", label: "설정", pendingLabel: "설정 불러오는 중…", icon: "settings" },
];

const adminItems: Array<{
  id: AdminPage;
  href: string;
  label: string;
  pendingLabel: string;
  icon: "calendar" | "book" | "bell" | "users" | "settings";
}> = [
  { id: "bookings", href: "/admin", label: "예약", pendingLabel: "예약 불러오는 중…", icon: "book" },
  { id: "slots", href: "/admin/slots", label: "운영시간", pendingLabel: "운영시간 불러오는 중…", icon: "calendar" },
  { id: "students", href: "/admin/students", label: "수강생", pendingLabel: "수강생 불러오는 중…", icon: "users" },
];

function TabIcon({ name }: { name: "calendar" | "book" | "bell" | "users" | "settings" }) {
  if (name === "calendar") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3.5" y="5" width="17" height="16" rx="3" />
        <path d="M7.5 3.5v3M16.5 3.5v3M4 9.5h16M8 13h2M14 13h2M8 17h2" />
      </svg>
    );
  }

  if (name === "book") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 4.5h11.5A2.5 2.5 0 0 1 19 7v13H7a2 2 0 0 1-2-2V4.5Z" />
        <path d="M5 17.5A2.5 2.5 0 0 1 7.5 15H19M9 8h6M9 11h6" />
      </svg>
    );
  }

  if (name === "users") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19ZM16 5.5a3 3 0 0 1 0 5.8M17 13h.5a3.5 3.5 0 0 1 3.5 3.5V19h-4" />
      </svg>
    );
  }

  if (name === "settings") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2.75v2M12 19.25v2M21.25 12h-2M4.75 12h-2M18.54 5.46l-1.42 1.42M6.88 17.12l-1.42 1.42M18.54 18.54l-1.42-1.42M6.88 6.88 5.46 5.46" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
    </svg>
  );
}

export function AppNavigation({
  role,
  active,
}: {
  role: "student";
  active: StudentPage;
} | {
  role: "admin";
  active: AdminPage;
}) {
  const items = role === "student" ? studentItems : adminItems;

  return (
    <nav className={`app-tab-nav app-tab-nav-${role}`} aria-label={role === "student" ? "학생 메뉴" : "선생님 메뉴"}>
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <NavigationLink
            key={item.id}
            href={item.href}
            className={`app-tab${isActive ? " is-active" : ""}`}
            ariaCurrent={isActive ? "page" : undefined}
            pendingLabel={item.pendingLabel}
          >
            <span className="app-tab-icon"><TabIcon name={item.icon} /></span>
            <span className="app-tab-label">{item.label}</span>
          </NavigationLink>
        );
      })}
    </nav>
  );
}
