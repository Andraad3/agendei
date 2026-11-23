import type { ReactNode } from "react";
import { Info, OctagonAlert, TriangleAlert, CircleCheck } from "lucide-react";
import { TONS, type Tom } from "./tons";

const ICONES = { success: CircleCheck, warning: TriangleAlert, danger: OctagonAlert, info: Info, neutral: Info };

/**
 * Mensagem de sucesso, aviso ou erro. Erro e aviso usam role="alert" (anunciados na hora); sucesso e
 * informação usam role="status". `inline` mostra só o texto colorido, para erro de campo.
 */
export function Alert({
  tone = "info",
  titulo,
  children,
  tamanho = "md",
  inline = false,
  icone = false,
  role,
  className = "",
  ...rest
}: {
  tone?: Tom;
  titulo?: string;
  children: ReactNode;
  tamanho?: "md" | "lg";
  inline?: boolean;
  icone?: boolean;
  role?: "alert" | "status";
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "role" | "title">) {
  const papel = role ?? (tone === "danger" || tone === "warning" ? "alert" : "status");
  const Icone = ICONES[tone];
  const caixa = inline
    ? `text-sm ${TONS[tone].texto}`
    : `${tamanho === "lg" ? "rounded-xl p-3 text-base" : "rounded-lg px-3 py-2 text-sm"} ${TONS[tone].suave}`;
  return (
    <div role={papel} {...rest} className={`${icone ? "flex items-start gap-2" : ""} ${caixa} ${className}`}>
      {icone && <Icone size={tamanho === "lg" ? 20 : 16} aria-hidden="true" className="mt-0.5 shrink-0" />}
      <div className="min-w-0">
        {titulo && <p className="font-semibold">{titulo}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
