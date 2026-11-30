/** Formata números nacionais com DDD e números brasileiros com código +55. */
export function formatarTelefoneReserva(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  const internacional = valor.startsWith("+") || (digitos.length > 11 && digitos.startsWith("55"));
  if (internacional && !digitos.startsWith("55")) return valor;
  const nacional = internacional ? digitos.slice(2) : digitos;
  if (nacional.length > 11) return valor;

  const prefixo = internacional ? "+55" : "";
  if (!nacional) return prefixo;
  const ddd = nacional.slice(0, 2);
  const numero = nacional.slice(2);
  const corte = numero.length > 8 ? 5 : 4;
  const local = numero.length > corte ? `${numero.slice(0, corte)}-${numero.slice(corte)}` : numero;
  const formatado = numero ? `(${ddd}) ${local}` : `(${ddd}`;
  return [prefixo, formatado].filter(Boolean).join(" ");
}
