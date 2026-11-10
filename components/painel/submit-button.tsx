"use client";

import { useFormStatus } from "react-dom";
import { buttonClass } from "./field";

export function SubmitButton({
  children,
  pendingLabel = "Salvando...",
  className = buttonClass,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingLabel : children}
    </button>
  );
}
