/**
 * Keys dos arquivos de foto. Função pura e única fonte do formato: o servidor gera a key (nunca o
 * cliente), a rota /arquivos valida a URL contra `chaveValida`, e a migration 0010 repete o mesmo
 * padrão num check constraint.
 *
 *   negocios/<business_id>/perfil/<uuid>.webp                    foto/logo do negócio
 *   negocios/<business_id>/profissionais/<staff_id>/<uuid>.webp  foto de um profissional
 *   negocios/<business_id>/servicos/<service_id>/<uuid>.webp     foto de um serviço (E3)
 *   negocios/<business_id>/banner/<uuid>.webp                    banner de fundo da página (E4)
 *
 * Uma key nova a cada envio: o arquivo é imutável (Cache-Control de um ano), então trocar a foto
 * troca a URL e o navegador nunca mostra a imagem antiga.
 */
import { randomUUID } from "node:crypto";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const CHAVE = new RegExp(
  `^negocios/${UUID}/(?:perfil/${UUID}|profissionais/${UUID}/${UUID}|servicos/${UUID}/${UUID}|banner/${UUID})\\.webp$`,
);
const UUID_RE = new RegExp(`^${UUID}$`);

/** Verdadeiro se a key tem exatamente o formato gerado pelo servidor (sem `..`, sem barra inicial). */
export function chaveValida(key: string): boolean {
  return CHAVE.test(key);
}

/** Key nova da foto do negócio. `id` só para testes; em produção é um uuid aleatório. */
export function chaveDaFotoDoNegocio(businessId: string, id: string = randomUUID()): string {
  exigirUuid(businessId, "businessId");
  exigirUuid(id, "id");
  return `negocios/${businessId}/perfil/${id}.webp`;
}

/** Key nova da foto de um profissional do negócio. */
export function chaveDaFotoDoProfissional(businessId: string, staffId: string, id: string = randomUUID()): string {
  exigirUuid(businessId, "businessId");
  exigirUuid(staffId, "staffId");
  exigirUuid(id, "id");
  return `negocios/${businessId}/profissionais/${staffId}/${id}.webp`;
}

/** Key nova de uma foto de serviço (E3). `id` só para testes; em produção é um uuid aleatório. */
export function chaveDaFotoDoServico(businessId: string, serviceId: string, id: string = randomUUID()): string {
  exigirUuid(businessId, "businessId");
  exigirUuid(serviceId, "serviceId");
  exigirUuid(id, "id");
  return `negocios/${businessId}/servicos/${serviceId}/${id}.webp`;
}

/** Key nova do banner de fundo do negócio (E4). `id` só para testes; em produção é um uuid aleatório. */
export function chaveDoBanner(businessId: string, id: string = randomUUID()): string {
  exigirUuid(businessId, "businessId");
  exigirUuid(id, "id");
  return `negocios/${businessId}/banner/${id}.webp`;
}

function exigirUuid(valor: string, nome: string): void {
  if (!UUID_RE.test(valor)) throw new RangeError(`${nome} não é um uuid: ${valor}`);
}
