/**
 * Gera o slug público de um negócio a partir do nome
 * (ex.: "Barbearia do Zé" -> "barbearia-do-ze").
 */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
