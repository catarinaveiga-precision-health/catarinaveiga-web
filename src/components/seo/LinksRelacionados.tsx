import { Link, useLocation } from "react-router-dom";
import relacionados from "@/data/links-relacionados.json";

// "Ler também" no fim das páginas de conteúdo. As ligações vêm de
// src/data/links-relacionados.json, o mesmo ficheiro que o prerender lê:
// o HTML estático e a página montada ficam com as mesmas ligações internas.
const porPagina = relacionados.porPagina as Record<string, { label: string; href: string }[]>;

const LinksRelacionados = () => {
  const { pathname } = useLocation();
  const ligacoes = porPagina[pathname.replace(/\/$/, "") || "/"];
  if (!ligacoes?.length) return null;
  return (
    <nav aria-label="Ler também" className="max-w-3xl mx-auto px-6 py-12">
      <p className="font-sans text-[11px] tracking-[0.25em] uppercase text-foreground/50 mb-4">Ler também</p>
      <ul className="space-y-2">
        {ligacoes.map((l) => (
          <li key={l.href}>
            <Link to={l.href} className="font-sans text-base text-foreground underline underline-offset-4 decoration-foreground/30 hover:decoration-foreground">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default LinksRelacionados;
