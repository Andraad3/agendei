import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Servidor Node autocontido (.next/standalone/server.js) para a imagem Docker (ver Dockerfile).
  output: "standalone",
  cacheComponents: true,
  // Permite abrir o dev em 127.0.0.1 além de localhost (recursos de dev do Next).
  allowedDevOrigins: ["127.0.0.1"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
