import type { ReactNode } from "react";
import { TONS, type Tom } from "./tons";

/** Rótulo curto de estado. O texto sempre diz o estado: a cor só reforça. */
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tom }) {
  return (
    <span
      // Sem letter-spacing: com tracking, a fonte em 10px deixava espaço falso depois de letras
      // como T e A ("CONVIT EENVIADO"). nowrap mantém o rótulo numa linha só.
      className={`inline-flex whitespace-nowrap rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase ${TONS[tone].suave}`}
    >
      {children}
    </span>
  );
}
