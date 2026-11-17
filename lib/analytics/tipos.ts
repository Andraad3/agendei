/** Tipos compartilhados pelo rastreador (cliente), pela API e pelo banco. Sem dependências. */
export type TipoDeEvento =
  | "page_view"
  | "service_click"
  | "step_view"
  | "whatsapp_click"
  | "instagram_click"
  | "map_click"
  | "share_click";

export type PassoDoEvento = "profissional" | "dia" | "horario" | "dados" | "confirmado";

/** Cliques que o rastreador envia por delegação (`data-evento`). */
export const TIPOS_DE_CLIQUE = ["service_click", "whatsapp_click", "instagram_click", "map_click", "share_click"] as const;
export type TipoDeClique = (typeof TIPOS_DE_CLIQUE)[number];
