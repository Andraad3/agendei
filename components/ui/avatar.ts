const colorTokens = [
  "blue",
  "green",
  "purple",
  "yellow",
  "red",
] as const;

export type AvatarColor = (typeof colorTokens)[number];

export function getAvatarIdentity(name: string): { initials: string; color: AvatarColor } {
  const normalized = name.trim().replace(/\s+/g, " ");
  const initials = normalized
    .split(" ")
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase("pt-BR") || "?";
  const hash = Array.from(normalized).reduce((sum, char) => sum + char.codePointAt(0)!, 0);
  return { initials, color: colorTokens[hash % colorTokens.length] };
}
