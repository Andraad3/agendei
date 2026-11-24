import Link from "next/link";
import type { ButtonHTMLAttributes, Ref } from "react";
import { Spinner } from "./spinner";

export type ButtonVariant =
  | "primary"
  | "default"
  | "subtle"
  | "danger"
  | "danger-subtle"
  | "danger-ghost"
  | "link"
  | "ticket"
  | "ticket-perigo"
  | "pilula"
  | "pilula-sm"
  | "cartaz"
  | "opcao"
  | "servico"
  | "horario";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

// Cada propriedade (gap, justify, font, raio, altura) é definida em um só lugar por botão: duas
// classes do Tailwind para a mesma propriedade não têm precedência garantida.
const BASE = "inline-flex items-center transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60";

/** Variantes do painel: só cor e borda. */
const PAINEL: Partial<Record<ButtonVariant, string>> = {
  primary: "bg-primary text-primary-contrast hover:bg-primary-hover",
  default: "border border-border bg-surface text-text hover:bg-hover",
  subtle: "text-muted hover:bg-hover",
  danger: "bg-danger-solid text-white hover:opacity-90",
  "danger-subtle": "border border-border bg-surface text-danger hover:bg-danger-bg",
  "danger-ghost": "text-danger hover:bg-danger-bg",
  link: "text-primary hover:underline",
  // Ação principal da página pública: o bilhete amarelo. `ticket-perigo` é o par destrutivo.
  ticket: "border border-ticket-tinta bg-ticket text-ticket-tinta motion-safe:active:scale-[.98]",
  "ticket-perigo": "border border-danger bg-surface text-danger hover:bg-danger-bg motion-safe:active:scale-[.98]",
};

/** Tamanhos. Em telas de toque o alvo tem 44px (`min-h-11`); de `sm` para cima volta ao compacto. */
const TAMANHOS: Record<ButtonSize, string> = {
  sm: "min-h-11 justify-center gap-2 rounded-sm px-2.5 text-xs font-medium sm:min-h-8",
  md: "min-h-11 justify-center gap-2 rounded-sm px-3 text-sm font-medium sm:min-h-9",
  lg: "min-h-14 justify-center gap-2 rounded-2xl px-6 text-lg font-semibold",
  /** Só ícone: quadrado, com `aria-label` obrigatório no uso. */
  icon: "size-11 justify-center rounded-sm text-sm font-medium sm:size-9",
};

/** Variantes da página pública: formato e altura próprios, então ignoram `size`. */
const PUBLICO: Partial<Record<ButtonVariant, string>> = {
  pilula:
    "min-h-14 w-full justify-start gap-3 rounded-full border border-border bg-surface/95 px-5 text-base font-semibold text-text shadow-md backdrop-blur-sm hover:bg-hover motion-safe:active:scale-[.99]",
  "pilula-sm":
    "min-h-11 justify-center gap-2 rounded-full border border-border bg-surface/95 px-4 text-sm font-semibold text-text shadow-md backdrop-blur-sm hover:bg-hover",
  // Sobre a cor cheia do negócio ou o banner: contorno, para não competir com o bilhete.
  cartaz:
    "min-h-11 justify-center gap-2 rounded-md border-2 border-current px-3.5 text-sm font-semibold text-[var(--negocio-texto)] hover:bg-[var(--negocio-profundo)]",
  opcao:
    "min-h-16 w-full justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3 text-left text-base text-text shadow-sm hover:border-[var(--accent)] motion-safe:active:scale-[.99]",
  servico:
    "min-h-16 w-full justify-between gap-3 rounded-full border border-border bg-surface/95 py-2 pl-2 pr-3 text-left text-base text-text shadow-md backdrop-blur-sm hover:bg-hover motion-safe:active:scale-[.99]",
  horario:
    "min-h-11 w-full justify-center rounded-xl border border-border bg-surface text-sm font-medium tabular-nums text-text hover:border-[var(--accent)] motion-safe:active:scale-[.97]",
};

/** Classes de um botão. Use em elementos que não são `Button` (por exemplo, `<a target="_blank">`). */
export function botaoClasse({
  variant = "primary",
  size,
  className = "",
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  const publico = PUBLICO[variant];
  const tamanho = size ?? (variant.startsWith("ticket") ? "lg" : "md");
  const forma = publico ?? `${TAMANHOS[tamanho]} ${PAINEL[variant]}`;
  return `${BASE} ${forma} ${className}`.trim();
}

/** Botão de ação: o único sistema de botões do app. `loading` troca o conteúdo por carregando e bloqueia o clique. */
export function Button({
  variant = "primary",
  size,
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={botaoClasse({ variant, size, className })}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

/** Link estilizado como botão para navegação. */
export function ButtonLink({
  href,
  children,
  variant = "primary",
  size,
  className = "",
  ...props
}: React.ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <Link href={href} {...props} className={botaoClasse({ variant, size, className })}>
      {children}
    </Link>
  );
}
