import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const SIMBOLO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 36" width="132" height="95"><path fill="#FFE66B" d="M4 0h42a4 4 0 0 1 4 4v9a5 5 0 0 0 0 10v9a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-9a5 5 0 0 0 0-10V4a4 4 0 0 1 4-4Z"/><path stroke="#C4211B" stroke-width="2.6" stroke-dasharray="3.5 3.5" d="M35 3v30"/><path fill="none" stroke="#C4211B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="m11 18 6 6 10-12"/></svg>`;

/** Gerado no build: o repositório não guarda PNG. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#C4211B" }}>
        <img alt="" width={132} height={95} src={`data:image/svg+xml,${encodeURIComponent(SIMBOLO)}`} />
      </div>
    ),
    size,
  );
}
