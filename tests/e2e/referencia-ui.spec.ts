import { expect, test } from "@playwright/test";

test("a referência /ui não existe em produção", async ({ request }) => {
  const resposta = await request.get("/ui");
  expect(resposta.status()).toBe(404);
});
