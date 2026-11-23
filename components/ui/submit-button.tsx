"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

/** Botão de envio de formulário: bloqueia durante o envio e troca o texto por `pendingLabel`. */
export function SubmitButton({
  children,
  pendingLabel = "Salvando...",
  variant = "primary",
  size,
  className = "",
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} loading={pending} className={className}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
