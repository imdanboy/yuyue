"use client";

import Link, { useLinkStatus } from "next/link";
import { useState, type ReactNode } from "react";

function NavigationLinkContent({
  children,
  pendingLabel,
  navigationStarted,
}: {
  children: ReactNode;
  pendingLabel: string;
  navigationStarted: boolean;
}) {
  const { pending } = useLinkStatus();
  const isPending = pending || navigationStarted;

  return (
    <span className="navigation-link-content" aria-busy={isPending}>
      <span aria-live="polite">{isPending ? pendingLabel : children}</span>
      <span className="inline-spinner" data-pending={isPending} aria-hidden="true" />
    </span>
  );
}

export function NavigationLink({
  href,
  className,
  children,
  pendingLabel = "화면 여는 중…",
}: {
  href: string;
  className?: string;
  children: ReactNode;
  pendingLabel?: string;
}) {
  const [navigationStarted, setNavigationStarted] = useState(false);

  return (
    <Link
      href={href}
      className={className}
      onNavigate={() => setNavigationStarted(true)}
    >
      <NavigationLinkContent pendingLabel={pendingLabel} navigationStarted={navigationStarted}>
        {children}
      </NavigationLinkContent>
    </Link>
  );
}
