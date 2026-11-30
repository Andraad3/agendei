import { ImageResponse } from "next/og";

// Imagem de compartilhamento do site inteiro (1200×630). As páginas filhas que têm foto própria
// (página pública do negócio) sobrescrevem esta no metadata delas.
export const alt = "Agendei: agenda online para negócios de horário marcado";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPEL = "#FAF8F3";
const TINTA = "#211C10";
const MUTED = "#544D3E";
const MARCA = "#C4211B";
const BILHETE = "#FFE66B";
const BILHETE_TINTA = "#1F1600";

/** Bilhete da marca em SVG simples (satori não aceita máscara): retângulo com o visto em vazado. */
function Bilhete() {
  return (
    <svg width="132" height="96" viewBox="0 0 50 36" style={{ display: "flex" }}>
      <path fill={MARCA} d="M4 0h42a4 4 0 0 1 4 4v9a5 5 0 0 0 0 10v9a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-9a5 5 0 0 0 0-10V4a4 4 0 0 1 4-4Z" />
      <path fill="none" stroke={PAPEL} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" d="m11 18 6 6 10-12" />
    </svg>
  );
}

export default function ImagemDeCompartilhamento() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "72px 80px",
          background: PAPEL,
          color: TINTA,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <Bilhete />
          <div style={{ display: "flex", fontSize: 96, fontWeight: 800, letterSpacing: -2 }}>agendei</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, maxWidth: 980 }}>
            Agenda online para negócios de horário marcado
          </div>
          <div style={{ display: "flex", fontSize: 32, color: MUTED }}>
            Página de reservas, agenda em tempo real e lembretes por e-mail
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              background: BILHETE,
              color: BILHETE_TINTA,
              border: `2px solid ${BILHETE_TINTA}`,
              borderRadius: 8,
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            Ver a demonstração
          </div>
        </div>
      </div>
    ),
    size,
  );
}
