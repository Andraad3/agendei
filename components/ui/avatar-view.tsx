import type { CSSProperties } from "react";
import { colorFor, getAvatarIdentity } from "./avatar";
import { FotoComFallback } from "./foto-com-fallback";

const avatarColors = {
  blue: "bg-pessoa-blue-bg text-pessoa-blue",
  purple: "bg-pessoa-purple-bg text-pessoa-purple",
  magenta: "bg-pessoa-magenta-bg text-pessoa-magenta",
  red: "bg-pessoa-red-bg text-pessoa-red",
  orange: "bg-pessoa-orange-bg text-pessoa-orange",
  yellow: "bg-pessoa-yellow-bg text-pessoa-yellow",
  green: "bg-pessoa-green-bg text-pessoa-green",
  teal: "bg-pessoa-teal-bg text-pessoa-teal",
};

const dimensoes = {
  sm: { classe: "size-5", texto: "text-[9px]", pixels: 20 },
  compact: { classe: "size-8", texto: "text-[11px]", pixels: 32 },
  md: { classe: "size-9", texto: "text-xs", pixels: 36 },
  lg: { classe: "size-24", texto: "text-3xl", pixels: 96 },
} as const;

export function Avatar({
  name,
  square = false,
  size = "md",
  style,
  colorKey,
  decorative = false,
  src,
}: {
  name: string;
  square?: boolean;
  size?: keyof typeof dimensoes;
  style?: CSSProperties;
  /** Nome de cor da paleta ("blue"...) ou uma chave qualquer, que vira cor por hash. */
  colorKey?: string;
  /** Dentro de um link/botão que já mostra o nome: o avatar não entra no nome acessível. */
  decorative?: boolean;
  /** URL da foto. Sem foto, ou se a imagem falhar, mostra as iniciais. */
  src?: string | null;
}) {
  const identity = getAvatarIdentity(name);
  const color = !colorKey
    ? identity.color
    : colorKey in avatarColors
      ? (colorKey as keyof typeof avatarColors)
      : colorFor(colorKey);
  const { classe, texto, pixels } = dimensoes[size];
  const forma = square ? "rounded-md" : "rounded-full";
  const acessibilidade = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": name };
  const iniciais = (
    <span
      {...acessibilidade}
      className={`inline-flex shrink-0 items-center justify-center ${classe} ${texto} ${forma} font-semibold ${avatarColors[color]}`}
      style={style}
    >
      {identity.initials}
    </span>
  );
  if (!src) return iniciais;
  return (
    <FotoComFallback
      src={src}
      alt={decorative ? "" : name}
      tamanho={pixels}
      className={`shrink-0 object-cover ${classe} ${forma}`}
      style={style}
      fallback={iniciais}
    />
  );
}
