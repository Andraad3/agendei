import { describe, expect, it } from "vitest";
import { calendarioReserva } from "./calendario-reserva";

const base = {
  id: "0b6f2c1e-1111-4222-8333-944455556666",
  inicio: new Date("2026-06-10T12:00:00.000Z"),
  fim: new Date("2026-06-10T12:30:00.000Z"),
  agora: new Date("2026-06-01T08:15:30.000Z"),
  titulo: "Corte · Navalha do Odair",
};

function linhas(ics: string): string[] {
  return ics.split("\r\n");
}

/** Desfaz a dobra de linhas da RFC 5545 (CRLF seguido de espaço). */
function desdobrar(ics: string): string {
  return ics.replace(/\r\n /g, "");
}

describe("calendarioReserva", () => {
  it("gera um VEVENT em UTC, com CRLF e fim do arquivo", () => {
    const ics = calendarioReserva(base);
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(linhas(ics)).toEqual(
      expect.arrayContaining([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "UID:0b6f2c1e-1111-4222-8333-944455556666@agendei.app",
        "DTSTAMP:20260601T081530Z",
        "DTSTART:20260610T120000Z",
        "DTEND:20260610T123000Z",
        "SUMMARY:Corte · Navalha do Odair",
        "END:VEVENT",
        "END:VCALENDAR",
      ]),
    );
  });

  it("inclui LOCATION só quando há endereço", () => {
    expect(desdobrar(calendarioReserva(base))).not.toContain("LOCATION:");
    expect(desdobrar(calendarioReserva({ ...base, local: null }))).not.toContain("LOCATION:");
    expect(desdobrar(calendarioReserva({ ...base, local: "Rua das Flores, 10" }))).toContain(
      "LOCATION:Rua das Flores\\, 10",
    );
  });

  it("escapa vírgula, ponto e vírgula, barra e quebra de linha no texto", () => {
    const ics = desdobrar(calendarioReserva({ ...base, titulo: "Corte, barba; a\\b\nobs" }));
    expect(ics).toContain("SUMMARY:Corte\\, barba\\; a\\\\b\\nobs");
  });

  it("dobra linhas longas em até 75 octetos, sem cortar caractere UTF-8", () => {
    const titulo = "Atendimento ção ".repeat(12).trim();
    const ics = calendarioReserva({ ...base, titulo });
    for (const linha of ics.split("\r\n")) {
      expect(Buffer.byteLength(linha)).toBeLessThanOrEqual(75);
    }
    expect(desdobrar(ics)).toContain(`SUMMARY:${titulo}`);
  });
});
