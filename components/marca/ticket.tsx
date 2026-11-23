import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

type TicketProps<T extends ElementType> = {
  /** Elemento raiz: `div` por padrão; use `a`, `Link`, `li` ou `article` conforme o papel. */
  as?: T;
  /** Conteúdo do canhoto, à direita do picote (hora, preço...). */
  canhoto?: ReactNode;
  /** `papel` é o bilhete principal; `claro`, os secundários. */
  tom?: "papel" | "claro";
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children">;

/**
 * Bilhete destacável. Picote e recortes são só CSS (ver `.ticket` em globals.css), então não
 * aparecem para leitores de tela; o texto segue a ordem corpo → canhoto. Encolhe até 320px.
 */
export function Ticket<T extends ElementType = "div">(ticket: TicketProps<T>) {
  const { as, canhoto, tom = "papel", className = "", children, ...props } = ticket as TicketProps<"div"> & { as?: ElementType };
  const Raiz: ElementType = as ?? "div";
  return (
    <Raiz {...props} data-tom={tom} data-canhoto={canhoto === undefined ? "nao" : undefined} className={`ticket ${className}`}>
      <div className="ticket-corpo">{children}</div>
      {canhoto !== undefined && <div className="ticket-canhoto">{canhoto}</div>}
    </Raiz>
  );
}
