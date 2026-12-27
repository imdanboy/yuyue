"use client";

import Link, { useLinkStatus } from "next/link";
import type { AriaAttributes, ReactNode } from "react";

function NavigationLinkContent({
  children,
  pendingLabel,
}: {
  children: ReactNode;
  pendingLabel: string;
}) {
  const { pending } = useLinkStatus();

  return (
    <span className="navigation-link-content" aria-busy={pending}>
      {children}
      <span className="inline-spinner" data-pending={pending} aria-hidden="true" />
      <span className="visually-hidden" aria-live="polite">{pending ? pendingLabel : ""}</span>
    </span>
  );
}

export function NavigationLink({
  href,
  className,
  children,
  pendingLabel = "화면 여는 중…",
  ariaCurrent,
  ariaLabel,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  pendingLabel?: string;
  ariaCurrent?: AriaAttributes["aria-current"];
  ariaLabel?: string;
}) {
  return (
    <Link
      href={href}
      className={className}
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
    >
      <NavigationLinkContent pendingLabel={pendingLabel}>{children}</NavigationLinkContent>
    </Link>
  );
}
