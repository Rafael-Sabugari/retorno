import type { NextConfig } from "next";

// cacheComponents fica desligado: quase todas as telas dependem do usuário logado
// e o vinext (Cloudflare) ainda não implementa esse recurso por completo.
const nextConfig: NextConfig = {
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
