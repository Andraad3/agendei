import type { CSSProperties } from "react";
import { getAvatarIdentity } from "./avatar";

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
}: {
  name: string;
  square?: boolean;
  size?: "sm" | "md" | "compact";
  style?: CSSProperties;
  colorKey?: string;
}) {
  const identity = getAvatarIdentity(name);
  const color = colorKey ? getAvatarIdentity(colorKey).color : identity.color;
  const initials = identity.initials;
  return (
    <span
      aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center ${size === "sm" ? "size-5 text-[9px]" : size === "compact" ? "size-8 text-[11px]" : "size-9 text-xs"} ${square ? "rounded-md" : "rounded-full"} font-semibold ${avatarColors[color]}`}
      style={style}
    >
      {initials}
    </span>
  );
}
