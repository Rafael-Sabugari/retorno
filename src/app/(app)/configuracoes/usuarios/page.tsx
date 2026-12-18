import type { Metadata } from "next";
import { sessao, PAPEIS, iniciais, type Papel } from "@/lib/sessao";
import { Cartao, Etiqueta } from "@/components/ui";
import { cancelarConvite } from "@/actions/config";
import { FormConvite } from "./FormConvite";
import { LinhaMembro } from "./LinhaMembro";

export const metadata: Metadata = { title: "Usuários e permissões" };

export default async function Usuarios() {
  const s = await sessao();
  const eid = s.atual.empresa_id;
  const [{ data: membros }, { data: convites }] = await Promise.all([
    s.supabase.from("membros").select("usuario_id, papel, criado_em").eq("empresa_id", eid).order("criado_em"),
    s.supabase.from("convites").select("id, email, papel, expira_em").eq("empresa_id", eid).is("aceito_em", null).is("cancelado_em", null).order("criado_em", { ascending: false }),
  ]);
  const ids = (membros ?? []).map((m) => m.usuario_id);
  const { data: perfis } = ids.length ? await s.supabase.from("perfis").select("id, nome, email").in("id", ids) : { data: [] };
  const perfil = new Map((perfis ?? []).map((p) => [p.id, p]));
  const contagem = (p: Papel) => (membros ?? []).filter((m) => m.papel === p).length;

  return (
    <div className="grid gap-5">
      <Cartao>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-linha px-6 py-5">
          <div>
            <h2 className="text-[17px] font-bold">Equipe e permissões</h2>
            <p className="mt-1 text-[13px] text-suave">Gerencie os papéis da sua equipe no Retorno.</p>
          </div>
        </div>
        <ul className="divide-y divide-linha">
          {(Object.keys(PAPEIS) as Papel[]).map((p) => (
            <li key={p} className="grid gap-1 px-6 py-3.5 sm:grid-cols-[160px_1fr_120px] sm:items-center">
              <span className="font-semibold">{PAPEIS[p].nome}</span>
              <span className="text-[13px] text-suave">{PAPEIS[p].descricao}</span>
              <span className="text-[13px] sm:text-right">{contagem(p)} {contagem(p) === 1 ? "usuário" : "usuários"}</span>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao>
        <div className="border-b border-linha px-6 py-5"><h2 className="text-[17px] font-bold">Convidar pessoa</h2></div>
        <div className="p-6"><FormConvite /></div>
      </Cartao>

      <Cartao>
        <div className="border-b border-linha px-6 py-5"><h2 className="text-[17px] font-bold">Pessoas</h2></div>
        <ul className="divide-y divide-linha">
          {(membros ?? []).map((m) => {
            const pf = perfil.get(m.usuario_id);
            const nome = pf?.nome || pf?.email || "Usuário";
            return (
              <LinhaMembro key={m.usuario_id} usuarioId={m.usuario_id} papel={m.papel as Papel} voce={m.usuario_id === s.user.id}
                iniciais={iniciais(nome)} nome={nome} email={pf?.email ?? ""} />
            );
          })}
          {(convites ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-claro text-[12px] font-semibold text-suave">@</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{c.email}</div>
                <div className="text-[12.5px] text-suave">Convite pendente · expira em {new Date(c.expira_em).toLocaleDateString("pt-BR")}</div>
              </div>
              <Etiqueta tom="atencao">{PAPEIS[c.papel as Papel].nome}</Etiqueta>
              <form action={cancelarConvite}><input type="hidden" name="id" value={c.id} /><button className="text-[13px] font-semibold text-atraso underline underline-offset-4">Cancelar convite</button></form>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}
