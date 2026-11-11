import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Saídas geradas por testes (relatório e traces do Playwright): não são código-fonte.
    "playwright-report/**",
    "test-results/**",
    // Bundles dos scripts gerados pelo esbuild (pnpm build:scripts): código de build, não fonte.
    "dist/**",
  ]),
]);

export default eslintConfig;
