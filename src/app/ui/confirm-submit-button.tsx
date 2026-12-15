"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> & {
  children: ReactNode;
  confirmPrompt: string;
  confirmLabel: string;
  pendingText: string;
};

export function ConfirmSubmitButton({
  children,
  confirmPrompt,
  confirmLabel,
  pendingText,
  className,
  disabled,
  ...props
}: Props) {
  const { pending } = useFormStatus();
  const [confirming, setConfirming] = useState(false);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) confirmButtonRef.current?.focus();
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        {...props}
        type="button"
        className={className}
        disabled={disabled || pending}
        onClick={() => setConfirming(true)}
      >
        {children}
      </button>
    );
  }

  return (
    <span className="confirm-submit" aria-live="polite">
      <span className="confirm-submit-prompt">{confirmPrompt}</span>
      <button
        {...props}
        ref={confirmButtonRef}
        type="submit"
        className={`${className ?? ""} confirm-submit-action`}
        disabled={disabled || pending}
        aria-busy={pending}
      >
        {pending ? pendingText : confirmLabel}
      </button>
      <button
        type="button"
        className="text-button confirm-submit-back"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        돌아가기
      </button>
    </span>
  );
}
