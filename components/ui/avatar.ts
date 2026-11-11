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

/** Mapeia qualquer identificador de forma estável para uma categoria da paleta. */
export function colorFor(key: string): AvatarColor {
  const normalized = key.trim().replace(/\\s+/g, " ").toLocaleLowerCase("pt-BR");
  const hash = Array.from(normalized).reduce((sum, char) => sum + char.codePointAt(0)!, 0);
  return colorTokens[hash % colorTokens.length];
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
