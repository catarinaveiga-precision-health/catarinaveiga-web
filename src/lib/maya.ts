import { supabase } from "@/integrations/supabase/client";
import { notificarLead } from "@/lib/notificarLead";
import { track } from "@/lib/analytics";

/* ─────────────────────────────────────────────────────────────────
   Maya · assistente de nutrição funcional (lado do browser)

   Duas coisas vivem aqui:
   1. A captura do email antes da conversa: mesmo caminho dos guias
      (tabela leads_avaliacao + notificação), com a etiqueta MAYA_TAG.
   2. O envio da conversa para /api/maya, que responde em streaming.

   A conversa não é guardada em lado nenhum: vive na memória da página
   e desaparece ao fechar o separador.
───────────────────────────────────────────────────────────────── */

export const MAYA_TAG = "maya-chef-funcional";
export const MAYA_URL = "/maya";
export const MAX_CARACTERES = 1500;

const EMAIL_KEY = "maya_email";

export type MensagemMaya = { role: "user" | "assistant"; content: string };

export function emailGuardado(): string | null {
  try {
    return localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

export async function entrarNaMaya(
  nome: string,
  email: string,
): Promise<{ ok: boolean; error?: string }> {
  const cleanNome = nome.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanNome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: "Nome e email válido são obrigatórios." };
  }

  const { error } = await supabase.from("leads_avaliacao").insert([
    {
      nome: cleanNome,
      email: cleanEmail,
      objetivos: [MAYA_TAG, "origem:maya"],
      follow_up_sent: true,
    } as any,
  ]);

  // Notificar sempre, mesmo que o Supabase falhe: o lead nao se perde.
  notificarLead({
    nome: cleanNome,
    email: cleanEmail,
    origem: "maya",
    notas: error ? "NOTA: a gravacao na base de dados falhou; este lead so existe aqui." : "",
  });

  if (error) console.error("maya lead error", error);

  // A conversa abre mesmo que a gravação falhe: a notificação já levou o contacto.
  try {
    localStorage.setItem(EMAIL_KEY, cleanEmail);
  } catch {
    /* storage indisponível: a sessão fica só em memória */
  }
  track("maya_lead");
  return { ok: true };
}

/* Envia a conversa e vai entregando a resposta à medida que chega. */
export async function perguntarMaya(
  email: string,
  mensagens: MensagemMaya[],
  aoReceber: (textoAteAgora: string) => void,
  sinal?: AbortSignal,
): Promise<{ ok: boolean; error?: string }> {
  let resposta: Response;
  try {
    resposta = await fetch("/api/maya", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, mensagens }),
      signal: sinal,
    });
  } catch {
    return { ok: false, error: "Sem ligação. Tenta outra vez." };
  }

  if (!resposta.ok || !resposta.body) {
    let mensagem = "A Maya não está disponível neste momento. Tenta mais tarde.";
    try {
      const dados = await resposta.json();
      if (typeof dados?.erro === "string") mensagem = dados.erro;
    } catch {
      /* resposta sem JSON: fica a mensagem genérica */
    }
    return { ok: false, error: mensagem };
  }

  const leitor = resposta.body.getReader();
  const descodificar = new TextDecoder();
  let texto = "";
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      texto += descodificar.decode(value, { stream: true });
      aoReceber(texto);
    }
  } catch {
    if (!texto) return { ok: false, error: "A ligação caiu a meio. Tenta outra vez." };
  }
  if (!texto.trim()) return { ok: false, error: "A Maya não respondeu. Tenta outra vez." };
  return { ok: true };
}
