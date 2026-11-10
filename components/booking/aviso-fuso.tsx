"use client";

import { useSyncExternalStore } from "react";

/** Mostra o fuso dos horários quando o aparelho do visitante está em outro fuso. */
export function AvisoFuso({ fuso, nomeFuso }: { fuso: string; nomeFuso: string }) {
  const fusoDoAparelho = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );

  if (!fusoDoAparelho || fusoDoAparelho === fuso) return null;

  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      Os horários estão no {nomeFuso}, que é diferente do fuso do seu aparelho.
    </p>
  );
}
