import { test as base } from "@playwright/test";
import { apagarNegocio, criarNegocio, type Negocio } from "./helpers/banco";

/**
 * `test` com um negócio pronto por teste (SQL direto, slug e dono aleatórios).
 * Tudo é apagado no fim do teste, mesmo se ele falhar.
 */
export const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio();
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

export { expect } from "@playwright/test";
