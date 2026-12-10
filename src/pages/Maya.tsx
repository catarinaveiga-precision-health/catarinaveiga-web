import { useEffect, useRef, useState, type ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { NavbarV2 } from "@/components/v2/layout/NavbarV2";
import { FooterV2 } from "@/components/v2/layout/FooterV2";
import LegalBand from "@/components/LegalBand";
import { Section } from "@/components/v2/ui/Section";
import { Container } from "@/components/v2/ui/Container";
import { Eyebrow } from "@/components/v2/ui/Eyebrow";
import { ButtonV2 } from "@/components/v2/ui/ButtonV2";
import {
  emailGuardado,
  entrarNaMaya,
  perguntarMaya,
  MAX_CARACTERES,
  type MensagemMaya,
} from "@/lib/maya";
import { track } from "@/lib/analytics";

/* Página da Maya, a assistente de nutrição funcional.
   Primeiro pede nome e email (uma vez por browser), depois abre a conversa.
   As instruções da Maya e a chave da API vivem no servidor (api/maya.ts). */

const SUGESTOES = [
  "Pequeno-almoço em 5 minutos",
  "Jantar para 4 em 15 minutos",
  "Um snack para a tarde",
];

/* A Maya escreve com **negrito** e listas simples. Isto desenha só isso. */
const comNegrito = (linha: string): ReactNode[] =>
  linha.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith("**") && parte.endsWith("**") ? (
      <strong key={i} className="font-medium text-v2-ink">
        {parte.slice(2, -2)}
      </strong>
    ) : (
      parte
    ),
  );

const TextoMaya = ({ texto }: { texto: string }) => (
  <>
    {texto.split("\n").map((linha, i) =>
      linha.trim() ? (
        <p key={i} className={i > 0 ? "mt-2" : undefined}>
          {comNegrito(linha)}
        </p>
      ) : null,
    )}
  </>
);

const Maya = () => {
  const [email, setEmail] = useState<string | null>(() => emailGuardado());

  // Porta de entrada
  const [nome, setNome] = useState("");
  const [emailForm, setEmailForm] = useState("");
  const [aEntrar, setAEntrar] = useState(false);
  const [erroEntrada, setErroEntrada] = useState<string | null>(null);

  // Conversa
  const [mensagens, setMensagens] = useState<MensagemMaya[]>([]);
  const [rascunho, setRascunho] = useState("");
  const [aResponder, setAResponder] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const caixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const caixa = caixaRef.current;
    if (caixa) caixa.scrollTop = caixa.scrollHeight;
  }, [mensagens]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroEntrada(null);
    setAEntrar(true);
    const r = await entrarNaMaya(nome, emailForm);
    setAEntrar(false);
    if (!r.ok) {
      setErroEntrada(r.error || "Erro ao guardar. Tenta novamente.");
      return;
    }
    setEmail(emailForm.trim().toLowerCase());
  };

  const enviar = async (texto: string) => {
    const pergunta = texto.trim();
    if (!pergunta || aResponder || !email) return;
    setErro(null);
    setRascunho("");

    const historico: MensagemMaya[] = [...mensagens, { role: "user", content: pergunta }];
    setMensagens([...historico, { role: "assistant", content: "" }]);
    setAResponder(true);
    if (mensagens.length === 0) track("maya_primeira_mensagem");

    const r = await perguntarMaya(email, historico, (ateAgora) =>
      setMensagens([...historico, { role: "assistant", content: ateAgora }]),
    );
    setAResponder(false);

    if (!r.ok) {
      // Tira a resposta vazia e devolve a pergunta à caixa, para não se perder.
      setMensagens(mensagens);
      setRascunho(pergunta);
      setErro(r.error || "Algo correu mal. Tenta outra vez.");
    }
  };

  const aoSubmeter = (e: React.FormEvent) => {
    e.preventDefault();
    void enviar(rascunho);
  };

  const aoTeclar = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void enviar(rascunho);
    }
  };

  const campo =
    "w-full rounded-full bg-white border border-v2-paper-line px-6 py-4 font-sans text-[15px] text-v2-ink placeholder:text-v2-ink-mute/50 focus:outline-none focus:border-v2-sage transition-colors";

  return (
    <div className="min-h-screen bg-v2-paper text-v2-ink font-sans antialiased">
      <Helmet>
        <title>Maya · Ideias de Refeições Anti-Inflamatórias | Catarina Veiga</title>
      </Helmet>
      <NavbarV2 />
      <main>
        <Section bg="paper" className="pt-36 md:pt-44 pb-20">
          <Container size="default">
            <div className="max-w-[720px] mx-auto">
              <Eyebrow>Maya · Assistente de nutrição funcional</Eyebrow>
              <h1 className="mt-6 font-serif text-display-2 text-v2-ink leading-[1.1] tracking-[-0.02em]">
                Não sabes o que cozinhar hoje?
              </h1>
              {/* Já em conversa, no telemóvel, o texto sai para a caixa caber no ecrã. */}
              <p
                className={`mt-6 font-sans text-body-lg-v2 text-v2-ink-mute leading-[1.55] max-w-[56ch] ${
                  email ? "hidden md:block" : ""
                }`}
              >
                Diz à Maya que refeição é, quanto tempo tens e para quantas
                pessoas. Recebes três opções anti-inflamatórias, com
                ingredientes da época.
              </p>

              {!email ? (
                <form onSubmit={entrar} className="mt-10 max-w-[440px] space-y-4">
                  <input
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Nome"
                    aria-label="Nome"
                    autoComplete="given-name"
                    required
                    className={campo}
                  />
                  <input
                    type="email"
                    value={emailForm}
                    onChange={(e) => setEmailForm(e.target.value)}
                    placeholder="Email"
                    aria-label="Email"
                    autoComplete="email"
                    required
                    className={campo}
                  />
                  {erroEntrada && (
                    <p className="font-sans text-body-sm-v2 text-v2-brick">{erroEntrada}</p>
                  )}
                  <ButtonV2 type="submit" size="lg" className="w-full" disabled={aEntrar}>
                    {aEntrar ? "A abrir..." : "Falar com a Maya"}
                  </ButtonV2>
                  <p className="font-sans text-[12px] text-v2-ink-mute/80 leading-[1.6]">
                    Gratuito, em troca do email. Sem spam, podes cancelar a
                    qualquer momento. A Maya é uma assistente de inteligência
                    artificial: as mensagens são processadas pela Anthropic
                    para gerar a resposta e não ficam guardadas neste site.{" "}
                    <Link to="/politica-privacidade" className="underline underline-offset-2">
                      Política de privacidade
                    </Link>
                    .
                  </p>
                </form>
              ) : (
                <div className="mt-8 md:mt-10 rounded-2xl border border-v2-paper-line bg-v2-paper-deep overflow-hidden">
                  <div
                    ref={caixaRef}
                    aria-live="polite"
                    className="h-[52vh] min-h-[320px] max-h-[560px] overflow-y-auto px-5 py-6 md:px-7 space-y-4"
                  >
                    {mensagens.length === 0 && (
                      <div>
                        <p className="font-sans text-body-v2 text-v2-ink-mute leading-[1.6]">
                          Escreve o que precisas, ou começa por aqui:
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {SUGESTOES.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => void enviar(s)}
                              className="rounded-full border border-v2-ink/15 bg-white px-4 py-2 font-sans text-[14px] text-v2-ink hover:border-v2-ink/40 transition-colors"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {mensagens.map((m, i) =>
                      m.role === "user" ? (
                        <div key={i} className="flex justify-end">
                          <p className="max-w-[85%] rounded-2xl rounded-br-md bg-v2-moss text-v2-paper px-4 py-3 font-sans text-[15px] leading-[1.55] whitespace-pre-wrap">
                            {m.content}
                          </p>
                        </div>
                      ) : (
                        <div key={i} className="flex justify-start">
                          <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-white border border-v2-paper-line px-4 py-3 font-sans text-[15px] text-v2-ink-mute leading-[1.6]">
                            {m.content ? (
                              <TextoMaya texto={m.content} />
                            ) : (
                              <span className="text-v2-ink-mute/60">A Maya está a escrever...</span>
                            )}
                          </div>
                        </div>
                      ),
                    )}
                  </div>

                  <form
                    onSubmit={aoSubmeter}
                    className="border-t border-v2-paper-line bg-white px-4 py-4 md:px-5"
                  >
                    {erro && (
                      <p role="alert" className="mb-3 font-sans text-body-sm-v2 text-v2-brick">
                        {erro}
                      </p>
                    )}
                    <div className="flex items-end gap-3">
                      <textarea
                        value={rascunho}
                        onChange={(e) => setRascunho(e.target.value)}
                        onKeyDown={aoTeclar}
                        rows={2}
                        maxLength={MAX_CARACTERES}
                        placeholder="Ex.: almoço para 2, tenho 10 minutos, sem glúten"
                        aria-label="Mensagem para a Maya"
                        className="flex-1 resize-none rounded-2xl border border-v2-paper-line px-4 py-3 font-sans text-[15px] text-v2-ink placeholder:text-v2-ink-mute/50 focus:outline-none focus:border-v2-sage transition-colors"
                      />
                      <ButtonV2 type="submit" disabled={aResponder || !rascunho.trim()}>
                        Enviar
                      </ButtonV2>
                    </div>
                  </form>
                </div>
              )}

              <p className="mt-6 font-sans text-[13px] text-v2-ink-mute/80 leading-[1.6] max-w-[62ch]">
                A Maya dá ideias de refeições. Não avalia sintomas, não fala de
                suplementos nem de análises, e não substitui uma consulta.
              </p>
            </div>
          </Container>
        </Section>
      </main>
      <LegalBand />
      <FooterV2 />
    </div>
  );
};

export default Maya;
