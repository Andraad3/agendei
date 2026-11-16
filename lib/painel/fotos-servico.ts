/**
 * Fotos dos serviços no painel (E3, db/migrations/0011_service_photos.sql). Tudo roda em
 * `withOwner`: a RLS (service_photos_owner_all) limita às fotos do negócio do dono.
 *
 * O arquivo vai para o armazenamento ANTES da linha no banco. Se o insert falha (serviço de outro
 * dono, limite de 6 fotos, erro de banco), a key nova é apagada: nada fica órfão. Remover uma
 * linha não apaga o arquivo aqui: a trigger service_photos_cleanup enfileira o job delete_object.
 */
import { pgHint, withOwner, type Sql } from "@/lib/db/client";
import type { FotoGaleriaProcessada } from "@/lib/imagens/processar";
import { chaveDaFotoDoServico } from "@/lib/storage/chave";
import type { Armazenamento } from "@/lib/storage/tipos";

/** Limite por serviço. Também está no banco (trigger check_service_photo_limit, migration 0011). */
export const MAX_FOTOS_POR_SERVICO = 6;
/** Texto alternativo: até 120 caracteres (check na tabela). */
export const MAX_TEXTO_ALTERNATIVO = 120;

export type FotoDoServico = {
  id: string;
  service_id: string;
  key: string;
  alt: string | null;
  position: number;
  width: number;
  height: number;
};

export type MotivoFalhaAdicionar = "servico-nao-encontrado" | "limite" | "erro";

export type ResultadoAdicionar =
  | { ok: true; foto: FotoDoServico }
  | { ok: false; motivo: MotivoFalhaAdicionar };

export type ResultadoMover = "movida" | "sem-vizinho" | "nao-encontrada";
export type DirecaoMover = "anterior" | "proxima";

type Registro = (mensagem: string, erro: unknown) => void;
const registrarPadrao: Registro = (mensagem, erro) => console.error(mensagem, erro);

/** Todas as fotos dos serviços do negócio, por serviço e na ordem de exibição. */
export async function listarFotosDoNegocio(userId: string, businessId: string, sql?: Sql): Promise<FotoDoServico[]> {
  return withOwner(
    userId,
    (tx) => tx<FotoDoServico[]>`
      select id, service_id, key, alt, position, width, height
        from public.service_photos
       where business_id = ${businessId}::uuid
       order by service_id, position`,
    sql,
  );
}

export type EntradaAdicionar = {
  userId: string;
  businessId: string;
  serviceId: string;
  imagem: FotoGaleriaProcessada;
  armazenamento: Armazenamento;
  /** Key nova (padrão: gerada aqui). Os testes passam uma fixa. */
  gerarChave?: () => string;
  sql?: Sql;
  registrar?: Registro;
};

/**
 * Adiciona uma foto ao final do serviço. Trava o serviço (for update) antes de calcular a próxima
 * posição, então dois envios simultâneos não pegam a mesma posição nem passam de 6.
 */
export async function adicionarFotoAoServico(entrada: EntradaAdicionar): Promise<ResultadoAdicionar> {
  const registrar = entrada.registrar ?? registrarPadrao;
  const chave = (entrada.gerarChave ?? (() => chaveDaFotoDoServico(entrada.businessId, entrada.serviceId)))();

  try {
    await entrada.armazenamento.put(chave, entrada.imagem.buffer, "image/webp");
  } catch (err) {
    registrar("foto de serviço: falha ao gravar no armazenamento", err);
    return { ok: false, motivo: "erro" };
  }

  try {
    const resultado = await withOwner(
      entrada.userId,
      async (tx) => {
        const [servico] = await tx<{ id: string }[]>`
          select id from public.services
           where id = ${entrada.serviceId}::uuid and business_id = ${entrada.businessId}::uuid
           for update`;
        if (!servico) return { ok: false, motivo: "servico-nao-encontrado" } as const;

        const [proxima] = await tx<{ position: number }[]>`
          select coalesce(max(position) + 1, 0)::int as position
            from public.service_photos where service_id = ${entrada.serviceId}::uuid`;

        const [foto] = await tx<FotoDoServico[]>`
          insert into public.service_photos (business_id, service_id, key, position, width, height)
          values (${entrada.businessId}::uuid, ${entrada.serviceId}::uuid, ${chave}, ${proxima.position},
                  ${entrada.imagem.width}, ${entrada.imagem.height})
          returning id, service_id, key, alt, position, width, height`;
        return { ok: true, foto } as const;
      },
      entrada.sql,
    );

    if (!resultado.ok) await apagarChave(entrada.armazenamento, chave, registrar);
    return resultado;
  } catch (err) {
    await apagarChave(entrada.armazenamento, chave, registrar);
    if (pgHint(err) === "too_many_photos") return { ok: false, motivo: "limite" };
    registrar("foto de serviço: falha ao gravar a linha", err);
    return { ok: false, motivo: "erro" };
  }
}

/**
 * Remove a foto e fecha o buraco nas posições seguintes (a unicidade é deferrable, então a
 * renumeração cabe numa só statement). Devolve false se a foto não existe ou não é do dono.
 */
export async function removerFotoDoServico(userId: string, fotoId: string, sql?: Sql): Promise<boolean> {
  return withOwner(
    userId,
    async (tx) => {
      const [removida] = await tx<{ service_id: string; position: number }[]>`
        delete from public.service_photos where id = ${fotoId}::uuid returning service_id, position`;
      if (!removida) return false;
      await tx`
        update public.service_photos set position = position - 1
         where service_id = ${removida.service_id}::uuid and position > ${removida.position}`;
      return true;
    },
    sql,
  );
}

/**
 * Troca a posição com a foto vizinha (anterior ou próxima), numa transação. Sem vizinho (já é a
 * primeira ou a última), não muda nada.
 */
export async function moverFotoDoServico(
  userId: string,
  fotoId: string,
  direcao: DirecaoMover,
  sql?: Sql,
): Promise<ResultadoMover> {
  return withOwner(
    userId,
    async (tx): Promise<ResultadoMover> => {
      const [atual] = await tx<{ service_id: string; position: number }[]>`
        select service_id, position from public.service_photos where id = ${fotoId}::uuid for update`;
      if (!atual) return "nao-encontrada";

      const alvo = direcao === "anterior" ? atual.position - 1 : atual.position + 1;
      const [vizinha] = await tx<{ id: string; position: number }[]>`
        select id, position from public.service_photos
         where service_id = ${atual.service_id}::uuid and position = ${alvo}
         for update`;
      if (!vizinha) return "sem-vizinho";

      await tx`
        update public.service_photos
           set position = case when id = ${fotoId}::uuid then ${vizinha.position}::int else ${atual.position}::int end
         where id in (${fotoId}::uuid, ${vizinha.id}::uuid)`;
      return "movida";
    },
    sql,
  );
}

/** Texto alternativo da foto. `alt` vazio ou só espaços vira null. Devolve false se não é do dono. */
export async function editarTextoAlternativo(
  userId: string,
  fotoId: string,
  alt: string | null,
  sql?: Sql,
): Promise<boolean> {
  const texto = alt?.trim() ? alt.trim() : null;
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`
      update public.service_photos set alt = ${texto}::text
       where id = ${fotoId}::uuid returning id`,
    sql,
  );
  return linhas.length > 0;
}

async function apagarChave(armazenamento: Armazenamento, chave: string, registrar: Registro): Promise<void> {
  try {
    await armazenamento.delete(chave);
  } catch (err) {
    registrar(`foto de serviço: não foi possível apagar a key órfã ${chave}`, err);
  }
}
