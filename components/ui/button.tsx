import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "default" | "subtle" | "danger" | "link";
type ButtonSize = "sm" | "md";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-contrast hover:bg-primary-hover",
  default: "border border-border bg-surface text-text hover:bg-hover",
  subtle: "text-muted hover:bg-hover",
  danger: "bg-danger-solid text-white hover:opacity-90",
  link: "text-primary hover:underline",
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 px-2.5 text-xs",
  md: "min-h-9 px-3 text-sm",
};

/** Botão de ação com variantes e tamanhos consistentes. */
export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${sizes[size]} ${variants[variant]} ${className}`}
    />
  );
}

/** Link estilizado como botão para navegação. */
export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return (
    <Link
      href={href}
      {...props}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-sm px-3 text-sm font-medium ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}
