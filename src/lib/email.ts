import "server-only";

const REMETENTE = "Retorno <nao-responda@rhpssystems.com.br>";

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Envia e-mail transacional pelo Resend. Sem chave configurada, não faz nada (e avisa no log). */
export async function enviarEmail({ para, assunto, titulo, texto, botao }: {
  para: string[]; assunto: string; titulo: string; texto: string; botao?: { rotulo: string; url: string };
}) {
  const chave = process.env.RESEND_API_KEY;
  if (!chave || para.length === 0) {
    if (!chave) console.warn("RESEND_API_KEY não configurada: e-mail não enviado.");
    return false;
  }
  const html = `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#101828">
  <div style="max-width:520px;margin:0 auto;padding:28px 20px">
    <div style="font-weight:bold;font-size:16px;margin-bottom:18px">Retorno</div>
    <div style="background:#fff;border:1px solid #e4e7ef;border-radius:12px;padding:24px">
      <h1 style="font-size:18px;margin:0 0 12px">${escapar(titulo)}</h1>
      <p style="font-size:14px;line-height:1.55;white-space:pre-line;margin:0 0 18px">${escapar(texto)}</p>
      ${botao ? `<a href="${escapar(botao.url)}" style="display:inline-block;background:#4352e3;color:#fff;text-decoration:none;font-weight:bold;font-size:14px;padding:10px 16px;border-radius:8px">${escapar(botao.rotulo)}</a>` : ""}
    </div>
    <p style="font-size:12px;color:#667085;margin-top:16px">Você recebe este aviso porque cuida desta vaga no Retorno.</p>
  </div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMETENTE, to: para, subject: assunto, html, text: `${titulo}\n\n${texto}${botao ? `\n\n${botao.rotulo}: ${botao.url}` : ""}` }),
  });
  if (!r.ok) console.error("Falha ao enviar e-mail", r.status, await r.text().catch(() => ""));
  return r.ok;
}
