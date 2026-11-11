import type { CSSProperties } from "react";
import { colorFor, getAvatarIdentity } from "./avatar";

const avatarColors = {
  blue: "bg-blue-soft text-blue-strong",
  purple: "bg-purple-soft text-purple-strong",
  magenta: "bg-magenta-soft text-magenta-strong",
  red: "bg-red-soft text-red-strong",
  orange: "bg-orange-soft text-orange-strong",
  yellow: "bg-yellow-soft text-yellow-strong",
  green: "bg-green-soft text-green-strong",
  teal: "bg-teal-soft text-teal-strong",
};

export function Avatar({
  name,
  square = false,
  size = "md",
  style,
  colorKey,
  decorative = false,
}: {
  name: string;
  square?: boolean;
  size?: "sm" | "md" | "compact";
  style?: CSSProperties;
  /** Nome de cor da paleta ("blue"...) ou uma chave qualquer, que vira cor por hash. */
  colorKey?: string;
  /** Dentro de um link/botão que já mostra o nome: o avatar não entra no nome acessível. */
  decorative?: boolean;
}) {
  const identity = getAvatarIdentity(name);
  const color = !colorKey
    ? identity.color
    : colorKey in avatarColors
      ? (colorKey as keyof typeof avatarColors)
      : colorFor(colorKey);
  const initials = identity.initials;
  return (
    <span
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": name })}
      className={`inline-flex shrink-0 items-center justify-center ${size === "sm" ? "size-5 text-[9px]" : size === "compact" ? "size-8 text-[11px]" : "size-9 text-xs"} ${square ? "rounded-md" : "rounded-full"} font-semibold ${avatarColors[color]}`}
      style={style}
    >
      {initials}
    </span>
  );
}
