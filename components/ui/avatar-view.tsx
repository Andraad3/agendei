import type { CSSProperties } from "react";
import { getAvatarIdentity } from "./avatar";

const avatarColors = {
  blue: "bg-avatar-blue-bg text-avatar-blue",
  green: "bg-avatar-green-bg text-avatar-green",
  purple: "bg-avatar-purple-bg text-avatar-purple",
  yellow: "bg-avatar-yellow-bg text-avatar-yellow",
  red: "bg-avatar-red-bg text-avatar-red",
};

export function Avatar({
  name,
  square = false,
  size = "md",
  style,
}: {
  name: string;
  square?: boolean;
  size?: "sm" | "md" | "compact";
  style?: CSSProperties;
}) {
  const { initials, color } = getAvatarIdentity(name);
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
