import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Link2, Facebook, Linkedin } from "lucide-react";
import { NavbarV2 } from "@/components/v2/layout/NavbarV2";
import { ArticleLeadMagnetCTA } from "@/components/v2/leadmagnet/ArticleLeadMagnetCTA";
import guiaSonoCapa from "@/assets/guia-sono-capa.webp";
import lerASeguir from "@/data/blog-ler-a-seguir.json";
import blogSeo from "@/data/blog-seo.json";
import blogVideos from "@/data/blog-videos.json";
import LegalBand from "@/components/LegalBand";
import { FooterV2 } from "@/components/v2/layout/FooterV2";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSanityPost, useSanityPosts } from "@/hooks/useSanityPosts";
import { useEffect, useState, useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PortableText } from "@portabletext/react";
import type { PortableTextComponents } from "@portabletext/react";
import { Helmet } from "react-helmet-async";
import { extractFaqFromBody, buildFaqJsonLd } from "@/lib/extractFaqFromBody";
import avisosSoLeitores from "@/data/avisos-so-leitores.json";
import { track } from "@/lib/analytics";
import { acuityUrl } from "@/lib/acuity";
import { StickyMobileCTA } from "@/components/v2/layout/StickyMobileCTA";
import ligacoesCorrigidas from "@/data/ligacoes-corrigidas.json";

// Ligações internas escritas no corpo dos artigos (Sanity): passam a relativas
// e ao endereço final, como no HTML estático (scripts/prerender.mjs), para não
// haver 404 nem saltos de redirecionamento.
const LIGACOES_CORRIGIDAS = ligacoesCorrigidas.mapa as Record<string, string>;
const normalizarHref = (href?: string) => {
  let h = (href || "").trim();
  h = h.replace(/^https?:\/\/(www\.)?catarinaveiga\.com(?=\/|$)/i, "") || (h ? "/" : h);
  if (h.startsWith("/")) {
    const [caminho, resto = ""] = h.split(/(?=[?#])/, 2);
    const limpo = caminho.length > 1 ? caminho.replace(/\/$/, "") : caminho;
    h = (LIGACOES_CORRIGIDAS[limpo] || limpo) + resto;
  }
  return h;
};

// Avisos que so os leitores veem: fora do HTML dos bots (scripts/prerender.mjs)
// e com data-nosnippet aqui, para o Google nao os usar em snippets nem resumos.
const AVISOS_LEITORES = avisosSoLeitores.regras.map((r) => new RegExp(r.p));
const textoDoBloco = (value: { children?: unknown[] }) =>
  (value.children || [])
    .map((c) => (typeof (c as { text?: unknown }).text === "string" ? (c as { text: string }).text : ""))
    .join("");
const eAvisoLeitores = (value: { children?: unknown[] }) =>
  AVISOS_LEITORES.some((re) => re.test(textoDoBloco(value)));

const portableTextComponents: PortableTextComponents = {
  block: {
    // O h1 da página é o título do artigo: um h1 no corpo passa a h2.
    h1: ({ children }) => (
      <h2 className="font-serif text-2xl md:text-3xl text-v2-ink mt-12 mb-4">{children}</h2>
    ),
    h2: ({ children }) => (
      <h2 className="font-serif text-2xl md:text-3xl text-v2-ink mt-12 mb-4">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="font-serif text-xl md:text-2xl text-v2-ink mt-8 mb-3">{children}</h3>
    ),
    normal: ({ children, value }) =>
      eAvisoLeitores(value) ? (
        <p data-nosnippet="" className="my-4 leading-relaxed">{children}</p>
      ) : (
        <p className="my-4 leading-relaxed">{children}</p>
      ),
    blockquote: ({ children }) => (
      <blockquote className="border-l-2 border-v2-golden pl-6 italic text-v2-ink/80 my-8 text-lg">
        {children}
      </blockquote>
    ),
  },
  marks: {
    strong: ({ children }) => (
      <strong className="font-semibold text-v2-ink">{children}</strong>
    ),
    em: ({ children }) => <em>{children}</em>,
    link: ({ children, value }) => (
      <a
        href={normalizarHref(value?.href)}
        target="_blank"
        rel="noopener noreferrer"
        className="text-v2-golden hover:text-v2-golden underline transition-colors"
      >
        {children}
      </a>
    ),
  },
  list: {
    bullet: ({ children }) => (
      <ul className="list-disc pl-6 space-y-2 my-6">{children}</ul>
    ),
    number: ({ children }) => (
      <ol className="list-decimal pl-6 space-y-2 my-6">{children}</ol>
    ),
  },
  listItem: {
    bullet: ({ children }) => <li>{children}</li>,
    number: ({ children }) => <li>{children}</li>,
  },
  types: {
    // Blocos especiais criados por script (não pelo editor do Sanity): tabela
    // de comparação, lista de sinais e fecho com botão de marcação. O HTML
    // estático (scripts/prerender.mjs) desenha os mesmos três blocos.
    tabela: ({ value }) => {
      const colunas: string[] = value?.colunas || [];
      const linhas: { _key?: string; celulas?: string[] }[] = value?.linhas || [];
      if (!colunas.length || !linhas.length) return null;
      return (
        <figure className="my-10 overflow-x-auto">
          {value.titulo && (
            <figcaption className="font-serif text-xl text-v2-ink mb-4">{value.titulo}</figcaption>
          )}
          <table className="w-full text-left text-[15px] border-collapse">
            <thead>
              <tr>
                {colunas.map((c, i) => (
                  <th key={i} className="py-3 px-3 border-b-2 border-v2-golden/60 font-sans font-semibold text-v2-ink align-bottom">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={l._key || i} className="border-b border-v2-ink/10">
                  {(l.celulas || []).map((c, j) => (
                    <td key={j} className={`py-3 px-3 align-top ${j === 0 ? "font-semibold text-v2-ink" : ""}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      );
    },
    listaSinais: ({ value }) => {
      const itens: string[] = value?.itens || [];
      if (!itens.length) return null;
      return (
        <aside className="my-10 rounded-2xl bg-v2-paper-deep ring-1 ring-v2-sage/25 p-6 md:p-8">
          {value.titulo && <p className="font-serif text-xl text-v2-ink mb-5">{value.titulo}</p>}
          <ul className="space-y-3">
            {itens.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden="true" className="mt-[2px] text-v2-golden">✓</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          {value.nota && <p className="mt-5 text-[15px] text-v2-ink/80">{value.nota}</p>}
        </aside>
      );
    },
    fechoConsulta: ({ value }) => (
      <aside className="my-12 rounded-2xl bg-v2-ink text-white p-8 md:p-10 text-center">
        {value?.titulo && <p className="font-serif text-2xl md:text-3xl leading-snug mb-4">{value.titulo}</p>}
        {value?.texto && <p className="text-white/75 mb-8 max-w-xl mx-auto">{value.texto}</p>}
        <a
          href={acuityUrl(value?.origem || "artigo-fecho")}
          className="inline-block bg-white text-v2-ink font-sans text-sm tracking-wide px-10 py-4 rounded-sm hover:bg-white/90 transition-colors"
        >
          {value?.botao || "Marcar consulta"}
        </a>
        {value?.alternativa && value?.alternativaHref && (
          <p className="mt-6 text-sm text-white/70">
            {value.alternativa}{" "}
            <Link to={value.alternativaHref} className="underline underline-offset-4 text-white">
              {value.alternativaTexto || "Saber mais"}
            </Link>
          </p>
        )}
      </aside>
    ),
    image: ({ value }) => {
      if (!value?.asset?.url) return null;
      return (
        <figure className="my-8">
          <img
            src={value.asset.url}
            alt={value.alt || ""}
            className="w-full rounded-xl"
            loading="lazy"
          />
          {value.alt && (
            <figcaption className="text-center text-v2-ink-mute text-sm mt-3 font-sans">
              {value.alt}
            </figcaption>
          )}
        </figure>
      );
    },
  },
};

const BlogArticle = () => {
  const { slug } = useParams();
  const { t, lang } = useLanguage();
  const { data: post, isLoading } = useSanityPost(slug || "");
  const { data: allPosts } = useSanityPosts();
  const [email, setEmail] = useState("");
  const [subscribing, setSubscribing] = useState(false);
  const faqItems = useMemo(() => extractFaqFromBody(post?.body), [post?.body]);
  const faqJsonLd = useMemo(() => buildFaqJsonLd(faqItems), [faqItems]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success(lang === "pt" ? "Link copiado!" : "Link copied!");
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribing(true);
    try {
      const { error } = await supabase
        .from("newsletter_subscribers")
        .insert({ email: email.trim(), source: "blog-article" });
      if (error) throw error;
      track("newsletter_subscricao", { origem: "artigo" });
      toast.success(lang === "pt" ? "Subscrito com sucesso!" : "Subscribed successfully!");
      setEmail("");
    } catch {
      toast.error(lang === "pt" ? "Erro ao subscrever." : "Failed to subscribe.");
    } finally {
      setSubscribing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-v2-paper">
        <NavbarV2 />
        <main className="pt-32 pb-20 px-6">
          <div className="max-w-3xl mx-auto animate-pulse space-y-4">
            <div className="h-8 bg-v2-paper-deep rounded w-1/3" />
            <div className="h-12 bg-v2-paper-deep rounded w-2/3" />
            <div className="h-64 bg-v2-paper-deep rounded w-full mt-8" />
          </div>
        </main>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-screen bg-v2-paper">
        <NavbarV2 />
        <main className="pt-32 pb-20 px-6 text-center">
          <h1 className="font-serif text-4xl text-v2-ink mb-4">{t("notfound.title")}</h1>
          <Link to="/blog" className="text-v2-golden hover:text-v2-golden transition-colors">
            ← {t("blog.back")}
          </Link>
        </main>
        <div className="max-w-3xl mx-auto px-6"><ArticleLeadMagnetCTA /></div>
      <LegalBand />
        <FooterV2 />
      </div>
    );
  }

  const title = post.title;
  const excerpt = post.excerpt;
  const coverUrl = post.mainImage?.asset?.url;
  // Sem publishedAt no Sanity, new Date(null) dava "1 de janeiro de 1970".
  const date = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(lang === "pt" ? "pt-PT" : "en-GB", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  const relatedPosts = allPosts?.filter((p) => p.slug.current !== post.slug.current).slice(0, 3) ?? [];

  // Título e descrição: o mesmo ficheiro que o prerender usa no HTML estático
  // (src/data/blog-seo.json). Sem isto, o Helmet trocava o título curto pelo
  // título longo do Sanity e deixava a descrição vazia nos artigos sem excerto.
  const titulos = blogSeo.titulos as Record<string, string>;
  const descricoes = blogSeo.descricoes as Record<string, string>;
  type Bloco = { _type?: string; children?: { text?: string }[] };
  const primeiroTexto = ((post.body ?? []) as Bloco[])
    .filter((b) => b?._type === "block")
    .map((b) => (b.children ?? []).map((c) => c.text ?? "").join(""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const seo = {
    title: `${(slug && titulos[slug]) || title} | Catarina Veiga`,
    description:
      (slug && descricoes[slug]) ||
      excerpt ||
      (primeiroTexto.length > 155 ? `${primeiroTexto.slice(0, 152).replace(/\s+\S*$/, "")}...` : primeiroTexto),
  };

  return (
    <div className="min-h-screen bg-v2-paper">
      <NavbarV2 />

      <Helmet>
        <title>{seo.title}</title>
        <meta name="description" content={seo.description} />
        <meta property="og:title" content={seo.title} />
        <meta property="og:description" content={seo.description} />
        {coverUrl && <meta property="og:image" content={coverUrl} />}
        <link rel="canonical" href={`https://www.catarinaveiga.com/blog/${slug}`} />
      </Helmet>

      {faqJsonLd && (
        <Helmet>
          <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>
        </Helmet>
      )}

      {/* Hero image */}
      {coverUrl && (
        <div className="relative w-full h-[400px] md:h-[500px] lg:h-[560px]">
          <img src={coverUrl} alt={post.mainImage?.alt || title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ivory via-ivory/50 to-transparent" />
        </div>
      )}

      <article className={`max-w-3xl mx-auto px-6 ${coverUrl ? "-mt-32 relative z-10" : "pt-32"}`}>
        {/* Header */}
        <div className="mb-12">
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 text-v2-golden hover:text-v2-golden transition-colors mb-8 font-serif text-xl"
          >
            <ArrowLeft size={14} /> {t("blog.back")}
          </Link>

          <div className="flex items-center gap-3 mb-6">
            {date && <time className="text-v2-ink-mute text-sm font-sans">{date}</time>}
            {post.category && (
              <>
                {date && <span className="text-v2-ink-mute">·</span>}
                <span className="text-v2-golden text-sm font-sans">{post.category}</span>
              </>
            )}
          </div>

          <h1 className="font-serif text-3xl md:text-5xl text-v2-ink mb-4 leading-tight">{title}</h1>
          {excerpt && <p className="text-v2-ink-mute text-lg font-light">{excerpt}</p>}

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-6">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-full border border-v2-paper-line text-xs font-sans text-v2-ink-mute"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Share bar */}
          <div className="flex items-center gap-3 mt-8 pt-6 border-t border-v2-paper-line">
            <span className="text-xs text-v2-ink-mute font-sans uppercase tracking-wider mr-2">
              {lang === "pt" ? "Partilhar" : "Share"}
            </span>
            <button
              onClick={handleCopyLink}
              className="w-9 h-9 rounded-full border border-v2-paper-line hover:border-v2-golden hover:bg-v2-paper-deep transition-all flex items-center justify-center"
              aria-label="Copy link"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 rounded-full border border-v2-paper-line hover:border-v2-golden hover:bg-v2-paper-deep transition-all flex items-center justify-center"
              aria-label="Share on Facebook"
            >
              <Facebook className="w-3.5 h-3.5" />
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 rounded-full border border-v2-paper-line hover:border-v2-golden hover:bg-v2-paper-deep transition-all flex items-center justify-center"
              aria-label="Share on LinkedIn"
            >
              <Linkedin className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Vídeo do artigo (2026-11-18): resumo animado, vertical e sem som.
            Os ficheiros estão em public/videos/<slug>.mp4 e .jpg; o mapa em
            src/data/blog-videos.json diz que artigos têm vídeo. */}
        {slug && (blogVideos as Record<string, { duracao: string }>)[slug] && (
          <figure className="mb-12 mx-auto max-w-[320px]">
            <video
              controls
              playsInline
              muted
              preload="none"
              poster={`/videos/${slug}.jpg`}
              className="w-full aspect-[9/16] rounded-2xl bg-v2-paper-deep ring-1 ring-v2-paper-line"
            >
              <source src={`/videos/${slug}.mp4`} type="video/mp4" />
            </video>
            <figcaption className="mt-3 text-center font-sans text-[13px] text-v2-ink-mute">
              O artigo em vídeo · {(blogVideos as Record<string, { duracao: string }>)[slug].duracao}, sem som
            </figcaption>
          </figure>
        )}

        {/* Article body — Portable Text */}
        <div className="text-v2-ink-mute text-[16px] leading-relaxed mb-16">
          {post.body && <PortableText value={post.body} components={portableTextComponents} />}
        </div>

        {/* Guia do sono · cartão contextual no fim dos artigos de sono
            (2026-08-25): a ligação entre a porta de pesquisa nº 1 e o
            lead magnet certo, feita por código, sem depender do CMS. */}
        {["acordar-as-4-da-manha-perimenopausa"].includes(slug || "") && (
          <Link
            to="/guia-sono"
            className="mb-16 flex flex-col sm:flex-row items-center gap-6 rounded-2xl bg-v2-paper-deep ring-1 ring-v2-sage/25 p-6 md:p-8 hover:ring-v2-sage/50 transition-all group"
          >
            <img
              src={guiaSonoCapa}
              alt='Capa do guia "Achas que tens insónia. Não tens."'
              className="w-24 h-auto rounded-sm shadow-[0_12px_28px_-12px_rgba(22,53,44,0.45)] shrink-0"
            />
            <div className="text-center sm:text-left">
              <p className="font-sans text-[11px] uppercase tracking-[0.18em] text-v2-sage">
                Guia gratuito · 18 páginas
              </p>
              <p className="mt-2 font-serif text-xl md:text-2xl text-v2-ink leading-[1.2]">
                Achas que tens insónia. Não tens.
              </p>
              <p className="mt-2 font-sans text-sm text-v2-ink-mute leading-[1.55]">
                Tudo o que leste neste artigo, organizado num protocolo de
                reset circadiano de 4 semanas, com autoavaliação e tracker.
              </p>
              <p className="mt-3 font-sans text-[12px] uppercase tracking-[0.14em] text-v2-sage-deep group-hover:text-v2-ink transition-colors">
                Receber o guia ›
              </p>
            </div>
          </Link>
        )}

        {/* Consulta · bloco de marcação no fim do artigo (2026-12-04). Até aqui
            o único caminho para a consulta era o último link do "Ler a
            seguir". Só para quem lê: não entra no HTML estático. */}
        {lang === "pt" && (
          <aside className="mb-16 rounded-2xl bg-v2-moss text-v2-paper p-8 md:p-12 text-center">
            <p className="font-sans text-[12px] uppercase tracking-[0.18em] text-v2-paper/70">
              Consulta inicial · 90 minutos · online
            </p>
            <p className="mt-4 font-serif text-2xl md:text-3xl leading-[1.25] max-w-[24ch] mx-auto">
              Reconheces-te no que acabaste de ler?
            </p>
            <p className="mt-4 font-sans text-sm md:text-base text-v2-paper/80 leading-[1.6] max-w-[46ch] mx-auto">
              Na consulta inicial leio a tua história e as tuas análises em conjunto,
              para perceber o que se passa no teu caso e o que fazer a seguir.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href={acuityUrl("artigo-fecho")}
                className="inline-flex items-center justify-center font-sans text-sm uppercase tracking-[0.12em] bg-v2-paper text-v2-ink hover:bg-white px-8 py-4 transition-colors"
              >
                Marcar consulta
              </a>
              <Link
                to="/avaliacao"
                className="font-sans text-sm text-v2-paper underline underline-offset-4 decoration-v2-paper/40 hover:decoration-v2-paper transition-colors"
              >
                Ou começa pela autoavaliação gratuita
              </Link>
            </div>
          </aside>
        )}

        {/* Ler a seguir · a página do tema e a consulta (2026-10-14). O mesmo
            mapa (src/data/blog-ler-a-seguir.json) entra no HTML estático. */}
        {lang === "pt" && (
          <nav aria-label="Ler a seguir" className="mb-16 border-t border-v2-paper-line pt-8">
            <p className="font-sans text-[12px] uppercase tracking-[0.18em] text-v2-ink-mute">Ler a seguir</p>
            <ul className="mt-4 space-y-3">
              {[
                ...((lerASeguir.porArtigo as Record<string, { href: string; label: string }[]>)[slug || ""] ?? lerASeguir.padrao),
                lerASeguir.consulta,
              ].map((l) => (
                <li key={l.href}>
                  <Link
                    to={l.href}
                    className="font-serif text-xl md:text-[1.4rem] leading-[1.3] text-v2-ink underline decoration-v2-sage/40 underline-offset-4 hover:decoration-v2-sage transition-colors"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/* Newsletter CTA */}
        <div className="mb-16 rounded-2xl bg-v2-paper-deep p-8 md:p-12 text-center">
          <h3 className="font-serif text-2xl md:text-3xl text-v2-ink mb-3">
            {lang === "pt" ? "Gostaste deste artigo?" : "Enjoyed this article?"}
          </h3>
          <p className="text-v2-ink-mute text-sm mb-6">
            {lang === "pt"
              ? "Subscreve para receber os próximos artigos diretamente no teu email."
              : "Subscribe to receive new articles directly in your inbox."}
          </p>
          <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={lang === "pt" ? "O teu email" : "Your email"}
              required
              className="flex-1 px-5 py-3 rounded-full border border-v2-paper-line bg-v2-paper font-sans text-sm text-v2-ink placeholder:text-v2-ink-mute focus:outline-none focus:ring-2 focus:ring-amber/40 transition-all"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="px-8 py-3 rounded-full bg-foreground text-v2-paper font-sans text-sm font-medium hover:bg-foreground/90 transition-all disabled:opacity-50"
            >
              {lang === "pt" ? "Subscrever" : "Subscribe"}
            </button>
          </form>
        </div>
      </article>

      {/* Related articles */}
      {relatedPosts.length > 0 && (
        <section className="bg-v2-paper-deep py-16 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-serif text-3xl text-v2-ink mb-8">
              {lang === "pt" ? "Também te pode interessar" : "You might also like"}
            </h2>
            <div className="grid md:grid-cols-3 gap-6">
              {relatedPosts.map((rp) => (
                <Link
                  key={rp._id}
                  to={`/blog/${rp.slug.current}`}
                  className="group relative block rounded-2xl overflow-hidden transition-all duration-500 hover:scale-[1.02]"
                  style={{ boxShadow: "0 4px 20px -4px hsl(30 17% 9% / 0.08)" }}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-v2-paper rounded-2xl">
                    {rp.mainImage?.asset?.url ? (
                      <img
                        src={rp.mainImage.asset.url}
                        alt={rp.mainImage.alt || rp.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full bg-v2-paper" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
                    <div className="absolute inset-0 p-6 md:p-8 flex flex-col justify-between">
                      <div className="flex justify-end">
                        {rp.publishedAt && (
                          <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-sans text-white border border-white/30">
                            {new Date(rp.publishedAt).toLocaleDateString(lang === "pt" ? "pt-PT" : "en-GB", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        )}
                      </div>
                      <div className="flex items-end justify-between gap-4">
                        <h3 className="text-white text-lg md:text-xl font-serif leading-snug flex-1">
                          {rp.title}
                        </h3>
                        <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white shrink-0 group-hover:bg-white/30 group-hover:scale-110 transition-all duration-300">
                          <ArrowUpRight className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <LegalBand />
      <FooterV2 />
      {lang === "pt" && <StickyMobileCTA />}
    </div>
  );
};

export default BlogArticle;
