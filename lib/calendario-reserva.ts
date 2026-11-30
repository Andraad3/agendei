/** Gera um VEVENT com instantes UTC e campos de texto escapados. */
export function calendarioReserva({ id, inicio, fim, agora, titulo, local }: {
  id: string;
  inicio: Date;
  fim: Date;
  agora: Date;
  titulo: string;
  local?: string | null;
}): string {
  const instante = (data: Date) => data.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const escapar = (texto: string) => texto.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Agendei//Reserva//PT",
    "BEGIN:VEVENT",
    `UID:${escapar(id)}@agendei.app`,
    `DTSTAMP:${instante(agora)}`,
    `DTSTART:${instante(inicio)}`,
    `DTEND:${instante(fim)}`,
    `SUMMARY:${escapar(titulo)}`,
    ...(local ? [`LOCATION:${escapar(local)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].map(dobrarLinha).join("\r\n") + "\r\n";
}

/** Limite de 75 octetos por linha, mantendo caracteres UTF-8 inteiros. */
function dobrarLinha(texto: string): string {
  let linha = "";
  let bytes = 0;
  for (const caractere of texto) {
    const tamanho = Buffer.byteLength(caractere);
    if (bytes + tamanho > 75) {
      linha += "\r\n ";
      bytes = 1;
    }
    linha += caractere;
    bytes += tamanho;
  }
  return linha;
}
