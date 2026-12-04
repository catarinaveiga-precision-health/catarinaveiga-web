import { Link, useLocation } from "react-router-dom";
import { GUIA_LANDING_URL, GUIA_SONO_LANDING_URL } from "@/lib/leadMagnet";

/* Bloco de captura no final de artigos do blog e páginas educativas.

   A oferta acompanha o tema da página (2026-12-04): o guia do sono nas
   páginas de sono e perimenopausa, o da saciedade nas de alimentação e
   insulina, e nenhum guia onde não há um que corresponda ao tema (ferritina,
   tiroide, vitamina D...). Nessas, o fecho da página já leva à autoavaliação
   e à consulta. */

const ROTAS_SONO = ["/perimenopausa-sintomas", "/blog/acordar-as-4-da-manha-perimenopausa"];

const SEM_GUIA = [
  "/ferritina-baixa-sintomas",
  "/tsh-normal-mas-com-sintomas",
  "/vitamina-d-valores-funcionais",
  "/fadiga-exames-normais",
  "/segunda-opiniao-analises-normais",
  "/medicina-funcional",
  "/testemunhos",
];

const VARIANTES = {
  saciedade: {
    titulo: "Ainda sente fome pouco depois de comer?",
    texto: "Receba gratuitamente o guia com explicação clínica + 29 receitas ricas em proteína.",
    href: GUIA_LANDING_URL,
  },
  sono: {
    titulo: "Achas que tens insónia. Não tens.",
    texto: "Recebe gratuitamente o guia com um protocolo de reset circadiano de 4 semanas, com autoavaliação e tracker.",
    href: GUIA_SONO_LANDING_URL,
  },
} as const;

export const ArticleLeadMagnetCTA = () => {
  const { pathname } = useLocation();
  if (SEM_GUIA.includes(pathname)) return null;
  const v = ROTAS_SONO.includes(pathname) ? VARIANTES.sono : VARIANTES.saciedade;

  return (
    <aside className="bg-v2-paper-deep border border-v2-paper-line px-8 py-12 md:px-12 md:py-14 my-16 text-center">
      <p className="font-sans text-mono-v2 uppercase tracking-[0.14em] text-v2-sage">
        Guia gratuito
      </p>
      <h2 className="mt-5 font-serif text-h2-v2 text-v2-ink leading-[1.2] tracking-[-0.01em] max-w-[26ch] mx-auto">
        {v.titulo}
      </h2>
      <p className="mt-6 font-sans text-body-v2 text-v2-ink-mute leading-[1.65] max-w-[48ch] mx-auto">
        {v.texto}
      </p>
      <div className="mt-9">
        <Link
          to={v.href}
          className="inline-flex items-center justify-center font-sans text-body-sm-v2 uppercase tracking-[0.12em] bg-v2-golden text-v2-paper hover:bg-v2-golden-deep px-8 py-4 transition-colors"
        >
          Receber o guia
        </Link>
      </div>
    </aside>
  );
};
