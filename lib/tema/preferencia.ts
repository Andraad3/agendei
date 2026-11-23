/**
 * Base do seletor manual de tema (a interface fica para depois). Sem preferência salva, vale o
 * sistema; com ela, `data-tema` no <html> força o modo (ver app/globals.css).
 */
export const PREFERENCIAS_DE_TEMA = ["sistema", "claro", "escuro"] as const;
export type PreferenciaDeTema = (typeof PREFERENCIAS_DE_TEMA)[number];

export const CHAVE_DO_TEMA = "agendei-tema";

export function lerPreferencia(valor: string | null | undefined): PreferenciaDeTema {
  return PREFERENCIAS_DE_TEMA.includes(valor as PreferenciaDeTema) ? (valor as PreferenciaDeTema) : "sistema";
}

/** Valor de `data-tema` para a preferência; `null` remove o atributo e devolve ao sistema. */
export function atributoDoTema(preferencia: PreferenciaDeTema): "claro" | "escuro" | null {
  return preferencia === "sistema" ? null : preferencia;
}

/** Roda antes da primeira pintura para não piscar o tema errado. Falha de storage mantém o sistema. */
export const SCRIPT_DO_TEMA = `try{var t=localStorage.getItem(${JSON.stringify(CHAVE_DO_TEMA)});if(t==="claro"||t==="escuro")document.documentElement.dataset.tema=t}catch(e){}`;
