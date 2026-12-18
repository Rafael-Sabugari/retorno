import { bindings, defineConfig, defineWorker } from "cf/config";

// Valores públicos (a chave "publishable" é feita para ficar no navegador; a RLS protege os dados).
// A chave secreta SUPABASE_SECRET_KEY é cadastrada só no painel do Cloudflare, como segredo.
export default defineConfig({
  worker: defineWorker({
    name: "retorno",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-18",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text("https://cnwiqlzoiwazuqmhykds.supabase.co"),
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: bindings.text("sb_publishable_sjHg40UZfjiTDgD6c1lHzw_HT1QyB5w"),
      NEXT_PUBLIC_SITE_URL: bindings.text("https://retorno.rhpssystems.workers.dev"),
    },
  }),
});
