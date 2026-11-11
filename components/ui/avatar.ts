export const colorTokens = [
  "blue",
  "purple",
  "magenta",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
] as const;

export type AvatarColor = (typeof colorTokens)[number];
export const DISTINCT_COLOR_ORDER = ["blue", "orange", "purple", "green", "magenta", "teal", "yellow", "red"] as const satisfies readonly AvatarColor[];

/** Mapeia qualquer identificador de forma estável para uma categoria da paleta. */
export function colorFor(key: string): AvatarColor {
  const normalized = key.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  const hash = Array.from(normalized).reduce((sum, char) => sum + char.codePointAt(0)!, 0);
  return colorTokens[hash % colorTokens.length];
}

/** Cores distintas pela posição em uma lista já ordenada; volta a repetir após oito itens. */
export function colorsForOrderedKeys(keys: readonly string[]): Map<string, AvatarColor> {
  return new Map(keys.map((key, index) => [key, DISTINCT_COLOR_ORDER[index % DISTINCT_COLOR_ORDER.length]]));
}

export function getAvatarIdentity(name: string): { initials: string; color: AvatarColor } {
  const normalized = name.trim().replace(/\s+/g, " ");
  const initials = normalized
    .split(" ")
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase("pt-BR") || "?";
  return { initials, color: colorFor(normalized) };
}
