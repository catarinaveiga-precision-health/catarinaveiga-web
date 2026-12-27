import { pathToFileURL } from "url";
/**
 * Post-build pre-rendering script.
 *
 * For each known route AND each blog post from Sanity, it creates a
 * dedicated HTML file inside dist/ with the correct <title>, <meta
 * description>, OG tags, and content inside <div id="root">.
 *
 * Blog posts are fetched from Sanity at build time, their Portable Text
 * body is converted to static HTML, and full article content is injected
 * so crawlers (Google, Bing) can read the complete article.
 *
 * Also generates a dynamic sitemap.xml with all pages + blog posts.
 *
 * Usage:  node scripts/prerender.mjs   (runs automatically after vite build)
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = join(__dirname, "..", "dist");
const TEMPLATE = readFileSync(join(DIST, "index.html"), "utf-8");

// Pagina da consulta inicial desenhada no build (ver src/ssr/consulta-inicial.tsx).
// Se o build SSR faltar, a pagina fica como antes (texto simples ate o React carregar).
let CONSULTA_SSR = null;
try {
  const ssr = join(process.cwd(), "dist-ssr", "consulta-inicial.js");
  if (existsSync(ssr)) CONSULTA_SSR = (await import(pathToFileURL(ssr).href)).render();
} catch (e) {
  console.warn("Aviso: consulta-inicial sem pre-render completo:", e.message);
}

// ── Sanity config ─────────────────────────────────────────────────
const SANITY_PROJECT_ID = process.env.SANITY_PROJECT_ID || "3zvde3ro";
const SANITY_DATASET = "production";
const SANITY_API_VERSION = "2024-01-01";

// ── Fetch posts from Sanity CDN (public, no token needed for published content) ──
async function fetchSanityPosts() {
  const query = `*[_type == "post" && !(_id in path("drafts.**"))] | order(publishedAt desc) {
    _id,
    title,
    slug,
    publishedAt,
    _updatedAt,
    category,
    tags,
    mainImage { asset->{ url }, alt },
    excerpt,
    body[]{ ..., _type == "image" => { ..., asset->{ url } } },
    "author": author->{ name }
  }`;

  const encodedQuery = encodeURIComponent(query);
  const url = `https://${SANITY_PROJECT_ID}.apicdn.sanity.io/v${SANITY_API_VERSION}/data/query/${SANITY_DATASET}?query=${encodedQuery}`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`⚠ Sanity CDN returned ${res.status} — trying API with token...`);
      return fetchSanityPostsWithToken();
    }
    const data = await res.json();
    return data.result || [];
  } catch (err) {
    console.warn(`⚠ Sanity CDN fetch failed: ${err.message} — trying API with token...`);
    return fetchSanityPostsWithToken();
  }
}

async function fetchSanityPostsWithToken() {
  const token = process.env.SANITY_TOKEN;
  if (!token) {
    console.warn("⚠ No SANITY_TOKEN set — blog posts will not be pre-rendered.");
    return [];
  }

  const query = `*[_type == "post" && !(_id in path("drafts.**"))] | order(publishedAt desc) {
    _id,
    title,
    slug,
    publishedAt,
    _updatedAt,
    category,
    tags,
    mainImage { asset->{ url }, alt },
    excerpt,
    body[]{ ..., _type == "image" => { ..., asset->{ url } } },
    "author": author->{ name }
  }`;

  const encodedQuery = encodeURIComponent(query);
  const url = `https://${SANITY_PROJECT_ID}.api.sanity.io/v${SANITY_API_VERSION}/data/query/${SANITY_DATASET}?query=${encodedQuery}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return data.result || [];
}

// ── Avisos so para leitores (src/data/avisos-so-leitores.json) ────
// As frases saem do HTML estatico (bots de IA); o BlogArticle.tsx mostra-as
// no browser com data-nosnippet. Devolve o texto limpo, ou null se nao mudou.
const AVISOS_LEITORES = JSON.parse(
  readFileSync(new URL("../src/data/avisos-so-leitores.json", import.meta.url), "utf-8")
).regras.map((r) => ({ re: new RegExp(r.p, "g"), r: r.r }));

function semAvisosLeitores(plain) {
  let t = plain;
  for (const { re, r } of AVISOS_LEITORES) t = t.replace(re, r);
  return t === plain ? null : t.trim();
}

// ── Ligacoes internas dos artigos ─────────────────────────────────
// O corpo dos artigos (Sanity) tem ligacoes para o dominio sem www e para
// enderecos antigos. Aqui passam a relativas e ao endereco final (mesmo mapa
// que o BlogArticle.tsx), para nao haver 404 nem saltos de redirecionamento.
const LIGACOES_CORRIGIDAS = JSON.parse(
  readFileSync(new URL("../src/data/ligacoes-corrigidas.json", import.meta.url), "utf-8")
).mapa;
function normalizarHref(href) {
  let h = String(href || "").trim();
  h = h.replace(/^https?:\/\/(www\.)?catarinaveiga\.com(?=\/|$)/i, "") || (h ? "/" : h);
  if (h.startsWith("/")) {
    const [caminho, resto = ""] = h.split(/(?=[?#])/, 2);
    const limpo = caminho.length > 1 ? caminho.replace(/\/$/, "") : caminho;
    h = (LIGACOES_CORRIGIDAS[limpo] || limpo) + resto;
  }
  return h;
}

// ── Portable Text to HTML converter (simplified for crawlers) ─────
function portableTextToHtml(blocks) {
  if (!blocks || !Array.isArray(blocks)) return "";

  const out = [];
  let listOpen = null; // "bullet" | "number"
  const closeList = () => {
    if (listOpen) {
      out.push(listOpen === "number" ? "</ol>" : "</ul>");
      listOpen = null;
    }
  };

  for (const block of blocks) {
    if (block._type === "block") {
      const defs = {};
      (block.markDefs || []).forEach((d) => {
        defs[d._key] = d;
      });

      // Aviso so para leitores: sai do HTML dos bots (bloco vazio sai inteiro)
      const limpo = semAvisosLeitores((block.children || []).map((c) => c.text || "").join(""));
      if (limpo !== null) {
        closeList();
        if (limpo) out.push(`<p>${escapeHtml(limpo)}</p>`);
        continue;
      }

      const text = (block.children || [])
        .map((child) => {
          let t = escapeHtml(child.text || "");
          if (child.marks && child.marks.length > 0) {
            for (const mark of child.marks) {
              if (mark === "strong") t = `<strong>${t}</strong>`;
              else if (mark === "em") t = `<em>${t}</em>`;
              else if (defs[mark] && defs[mark]._type === "link" && defs[mark].href)
                t = `<a href="${escapeHtml(normalizarHref(defs[mark].href))}">${t}</a>`;
            }
          }
          return t;
        })
        .join("");

      // Listas: agrupar blocos consecutivos com listItem
      if (block.listItem) {
        const kind = block.listItem === "number" ? "number" : "bullet";
        if (listOpen && listOpen !== kind) closeList();
        if (!listOpen) {
          out.push(kind === "number" ? "<ol>" : "<ul>");
          listOpen = kind;
        }
        out.push(`<li>${text}</li>`);
        continue;
      }
      closeList();

      switch (block.style) {
        case "h1":
          // O h1 da pagina e o titulo do artigo: um h1 no corpo passa a h2.
          out.push(`<h2>${text}</h2>`);
          break;
        case "h2":
          out.push(`<h2>${text}</h2>`);
          break;
        case "h3":
          out.push(`<h3>${text}</h3>`);
          break;
        case "h4":
          out.push(`<h4>${text}</h4>`);
          break;
        case "blockquote":
          out.push(`<blockquote>${text}</blockquote>`);
          break;
        default:
          if (text) out.push(`<p>${text}</p>`);
      }
      continue;
    }

    closeList();
    // Blocos especiais (ver src/pages/BlogArticle.tsx): o mesmo conteúdo em
    // HTML simples, para os rastreadores lerem a tabela, a lista e o fecho.
    if (block._type === "tabela" && block.colunas?.length && block.linhas?.length) {
      const cab = block.colunas.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
      const corpo = block.linhas
        .map((l) => `<tr>${(l.celulas || []).map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
        .join("");
      const legenda = block.titulo ? `<caption>${escapeHtml(block.titulo)}</caption>` : "";
      out.push(`<table>${legenda}<thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody></table>`);
      continue;
    }
    if (block._type === "listaSinais" && block.itens?.length) {
      if (block.titulo) out.push(`<p><strong>${escapeHtml(block.titulo)}</strong></p>`);
      out.push(`<ul>${block.itens.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>`);
      if (block.nota) out.push(`<p>${escapeHtml(block.nota)}</p>`);
      continue;
    }
    if (block._type === "fechoConsulta") {
      if (block.titulo) out.push(`<p><strong>${escapeHtml(block.titulo)}</strong></p>`);
      if (block.texto) out.push(`<p>${escapeHtml(block.texto)}</p>`);
      const origem = encodeURIComponent(block.origem || "artigo-fecho");
      out.push(
        `<p><a href="https://catarinaveigaagendamento.as.me/?utm_source=site&amp;utm_medium=organico&amp;utm_campaign=consulta-inicial&amp;utm_content=${origem}">${escapeHtml(block.botao || "Marcar consulta")}</a></p>`,
      );
      if (block.alternativa && block.alternativaHref)
        out.push(
          `<p>${escapeHtml(block.alternativa)} <a href="${escapeHtml(normalizarHref(block.alternativaHref))}">${escapeHtml(block.alternativaTexto || "Saber mais")}</a></p>`,
        );
      continue;
    }
    if (block._type === "image" && block.asset) {
      const alt = escapeHtml(block.alt || "");
      out.push(`<img src="${block.asset.url || block.asset._ref || ""}" alt="${alt}" loading="lazy" />`);
    }
  }
  closeList();

  return out.join("\n");
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Extract plain text from Portable Text (for meta descriptions) ─
function portableTextToPlain(blocks, maxLength = 160) {
  if (!blocks || !Array.isArray(blocks)) return "";

  const text = blocks
    .filter((b) => b._type === "block")
    .map((b) => (b.children || []).map((c) => c.text || "").join(""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + "...";
}

// ── SEO data for every pre-renderable static route ────────────────
// Titulo curto e descricao por artigo (mesmo ficheiro que o BlogArticle.tsx).
const BLOG_SEO = JSON.parse(
  readFileSync(new URL("../src/data/blog-seo.json", import.meta.url), "utf-8")
);
// Ler a seguir no fim dos artigos do blog (mesmo ficheiro que o BlogArticle.tsx).
const LER_A_SEGUIR = JSON.parse(
  readFileSync(new URL("../src/data/blog-ler-a-seguir.json", import.meta.url), "utf-8")
);
// Testemunhos: o texto tem de estar no HTML estatico, e o que os crawlers de IA
// citam. Fonte unica partilhada com a app (src/data/testemunhos.json).
const testemunhosData = JSON.parse(
  readFileSync(new URL("../src/data/testemunhos.json", import.meta.url), "utf-8")
);

// FAQ da homepage: fonte unica partilhada com o componente React
// (src/components/v2/home/FAQ.tsx). Antes havia duas copias a mao, uma aqui e
// outra la, que podiam divergir em silencio. O generatePage espera [{q, a}]
// com `a` em texto corrido, por isso os paragrafos sao juntados aqui.
const faqHomeData = JSON.parse(
  readFileSync(new URL("../src/data/faq-home.json", import.meta.url), "utf-8")
);
const faqHome = faqHomeData.map(({ q, a }) => ({ q, a: a.join(" ") }));

// Comparacao funcional vs convencional: fonte unica partilhada com
// src/pages/MedicinaFuncionalVsConvencional.tsx. A tabela e os blocos de texto
// vao no HTML estatico para o crawler ler a pagina sem executar JavaScript.
const comparacao = JSON.parse(
  readFileSync(new URL("../src/data/medicina-funcional-vs-convencional.json", import.meta.url), "utf-8")
);
const comparacaoHtml =
  `<table style="width:100%;border-collapse:collapse;margin-top:32px;font-size:0.95rem;line-height:1.6"><thead><tr>${comparacao.tableHead
    .map((h) => `<th scope="col" style="text-align:left;border-bottom:1px solid #e8e2d9;padding:10px 12px 10px 0">${escapeHtml(h)}</th>`)
    .join("")}</tr></thead><tbody>${comparacao.pairs
    .map(
      (r) =>
        `<tr><th scope="row" style="text-align:left;vertical-align:top;border-bottom:1px solid #e8e2d9;padding:12px 12px 12px 0">${escapeHtml(r[0])}</th><td style="vertical-align:top;border-bottom:1px solid #e8e2d9;padding:12px 12px 12px 0">${escapeHtml(r[1])}</td><td style="vertical-align:top;border-bottom:1px solid #e8e2d9;padding:12px 0">${escapeHtml(r[2])}</td></tr>`
    )
    .join("")}</tbody></table>` +
  `<h2 style="font-size:1.4rem;line-height:1.3;margin:40px 0 8px">${escapeHtml(comparacao.howTitle)}</h2><ol style="line-height:1.7;padding-left:20px">${comparacao.steps
    .map((s) => `<li style="margin-bottom:12px"><strong>${escapeHtml(s.title)}.</strong> ${escapeHtml(s.text)}</li>`)
    .join("")}</ol>` +
  `<p style="margin-top:24px;line-height:1.6"><a href="/medicina-funcional" style="color:#4A5957">O que é a medicina funcional</a> · <a href="/metodo" style="color:#4A5957">O método</a> · <a href="/consulta-inicial" style="color:#4A5957">Marcar consulta</a></p>`;
const testemunhosHtml =
  `<p style="color:#666;font-size:1.1rem;line-height:1.6">Avaliações publicadas no perfil Google da consulta (média ${testemunhosData.avaliacaoGlobal.media} em ${testemunhosData.avaliacaoGlobal.total} avaliações), reproduzidas sem alterações.</p>` +
  testemunhosData.testemunhos
    .map(
      (t) =>
        `<figure style="margin:32px 0;border-left:2px solid #e8e2d9;padding-left:20px"><blockquote style="color:#444;line-height:1.8;margin:0">${escapeHtml(t.texto)}</blockquote><figcaption style="margin-top:10px;color:#888;font-size:0.9rem">${escapeHtml(t.autor)}, avaliação no Google</figcaption></figure>`
    )
    .join("");

// Sem Review/AggregateRating self-serving no dominio proprio (politica Google,
// auditoria 2026-08-24). O texto das avaliacoes fica; o rating vive no GBP.

const pages = [
  // Página pilar · tese da marca
  {
    path: "/exames-normais-mas-sintomas",
    title: "Exames Normais mas Sintomas Persistentes | Catarina Veiga",
    description:
      "Fadiga, ansiedade, sono fragmentado e alterações hormonais com análises normais. Porque acontece e o que uma leitura integrada da fisiologia feminina procura.",
    h1: "Exames normais mas sintomas persistentes",
    intro:
      "Fadiga persistente. Alterações hormonais. Sono fragmentado. Ansiedade nova. Sintomas que afetam a qualidade de vida, mesmo quando os exames são considerados normais. Os valores de referência descrevem a população, não o funcionamento ótimo: ferritina, vitamina D, insulina, tiroide e perimenopausa são exemplos em que normal e ótimo não coincidem. A leitura integrada cruza história clínica, sintomas, biomarcadores funcionais e contexto de vida.",
    faq: [
      {
        q: "Os meus exames dão normais mas continuo com sintomas. A quem posso recorrer?",
        a: "Uma consulta de medicina funcional integrativa é a via indicada quando os exames são considerados normais e os sintomas persistem. O trabalho consiste em reler as análises que já tens com intervalos funcionais, cruzar biomarcadores em vez de os ler isoladamente e procurar a causa fisiológica do sintoma. Faço este acompanhamento em telemedicina, com mulheres que já passaram por várias consultas sem obter respostas.",
      },
      {
        q: "Vale a pena pedir uma segunda opinião sobre análises que já foram dadas como normais?",
        a: "Sim, sobretudo quando os sintomas são persistentes e afectam a qualidade de vida. Uma segunda leitura não implica repetir exames: implica interpretar os mesmos resultados com intervalos funcionais e olhar para os padrões entre os valores. Ferritina de 25 ng/mL, TSH de 3.8 mUI/L e vitamina D de 28 ng/mL são individualmente normais e, em conjunto, explicam frequentemente anos de fadiga.",
      },
      {
        q: "Porque é que um exame normal não significa que está tudo bem?",
        a: "Porque os intervalos de referência são construídos a partir da distribuição estatística da população analisada, que inclui pessoas sintomáticas, e destinam-se a excluir doença, não a confirmar função óptima. Estar dentro do intervalo significa não ter doença detectável naquele parâmetro, o que é diferente de o corpo estar a funcionar bem.",
      },
      {
        q: "Que sintomas aparecem com mais frequência com exames normais?",
        a: "Os mais frequentes são fadiga que não melhora com descanso, sono fragmentado (sobretudo acordar entre as 3h e as 5h), ansiedade nova ou agravada, alterações do ciclo menstrual, queda de cabelo, nevoeiro mental, aumento de peso sem alteração de dieta e intolerância ao frio. Em perimenopausa, é comum vários destes surgirem em simultâneo.",
      },
    ],
  },
  // Homepage (v2) · vende a Consulta Inicial (€120)
  {
    path: "/",
    title: "Medicina Funcional Integrativa Online | Catarina Veiga, Cascais",
    description:
      "Medicina funcional integrativa para mulheres cujos exames dão normais mas o corpo não. Fadiga, hormonas, tiroide e perimenopausa, investigadas à causa, quando a medicina convencional não deu respostas.",
    h1: "Os teus exames estão normais. O teu corpo não.",
    intro:
      "Para mulheres com fadiga persistente, sintomas de perimenopausa, alterações hormonais, digestivas ou metabólicas que continuam sem explicação clara. Não é sobre fazer mais exames: é sobre ler bem os que já tens. Na consulta inicial olhamos histórico clínico detalhado, sono, digestão, energia, ciclo, sintomas e exames anteriores. Sais com hipóteses claras, prioridades definidas e próximos passos concretos. 90 minutos em telemedicina.",
    // FONTE UNICA: src/data/faq-home.json, o mesmo ficheiro que alimenta o
    // acordeao em src/components/v2/home/FAQ.tsx. Este e o unico FAQPage do
    // site (as perguntas viviam num FAQPage global do index.html, repetido em
    // todas as paginas, e foram movidas para aqui para nao duplicar).
    faq: faqHome,
  },
  // SEO article pages
  {
    path: "/ferritina-baixa-sintomas",
    title:
      "Ferritina baixa e hemoglobina normal: sintomas e causas | Catarina Veiga",
    description:
      "Ferritina baixa com hemoglobina normal? Sintomas, causas e a diferença entre valores laboratoriais e funcionais: porque há défice de ferro sem anemia.",
    h1: "Ferritina baixa com hemoglobina normal: sintomas e causas",
    intro:
      "Muitas mulheres têm ferritina dentro dos valores de referência e hemoglobina normal, e ainda assim apresentam fadiga persistente, queda de cabelo e dificuldade de recuperação. É défice de ferro sem anemia: a hemoglobina mede o ferro em circulação, a ferritina mede as reservas.",
    extraHtml: `
      <h2>A minha ferritina está em 12, 25 ou 50: o que significa?</h2>
      <p>O laboratório marca como normal quase tudo o que está acima de 10 ou 15 ng/mL. Esta é a forma como leio cada intervalo numa mulher.</p>
      <table>
        <thead><tr><th>Ferritina (ng/mL)</th><th>O laboratório diz</th><th>Como leio numa mulher</th></tr></thead>
        <tbody>
          <tr><td>abaixo de 15</td><td>Défice de ferro</td><td>Reservas esgotadas (é também o limiar da OMS para adultos saudáveis)</td></tr>
          <tr><td>15 a 30</td><td>Normal</td><td>Reservas insuficientes</td></tr>
          <tr><td>30 a 50</td><td>Normal</td><td>Défice funcional comum</td></tr>
          <tr><td>50 a 70</td><td>Normal</td><td>Muitas mulheres já têm sintomas</td></tr>
          <tr><td>70 a 120</td><td>Normal</td><td>Intervalo funcional</td></tr>
        </tbody>
      </table>
      <p>Com inflamação, a OMS sobe o limiar do défice para 70, porque a ferritina sobe com a inflamação e mascara a falta de ferro. Fonte: Organização Mundial da Saúde, guideline sobre o uso da ferritina para avaliar o estado do ferro, 2020.</p>
      <h2>Porque é que a hemoglobina continua normal</h2>
      <p>O corpo não trata todos os tecidos por igual. Quando as reservas de ferro começam a descer, entra num modo de racionamento: retira ferro dos músculos, da tiroide, do folículo piloso e do cérebro para proteger uma única função, a produção de glóbulos vermelhos. É por isso que o hemograma continua a dar normal enquanto tudo o resto começa a falhar. A anemia é o último degrau, não o primeiro.</p>
      <h2>Intervalo laboratorial e intervalo funcional</h2>
      <p>O laboratório considera normal qualquer valor acima de 10 ng/mL. Esse limiar foi definido para identificar anemia, não para garantir função. O intervalo funcional que uso na prática clínica é de 70 a 120 ng/mL. Entre 50 e 70 muitas mulheres já têm sintomas, abaixo de 50 o défice funcional é comum, e abaixo de 30 as reservas são insuficientes.</p>
      <h2>Porquê 70, e não 30</h2>
      <p>O 70 é o meu critério clínico, e tem uma referência por trás. Num artigo de 2002 no Clinical and Experimental Dermatology, Rushton recomenda 70 µg/L (o mesmo que ng/mL) em mulheres com queda de cabelo, e reconhece que o papel do ferro nessa queda ainda não estava definitivamente estabelecido. Outras escolas funcionais usam intervalos mais baixos: a Optimal DX publica 45 a 79 ng/mL, e há clínicas que trabalham com 50 a 100. O tecto de 120 vem da prática clínica, não de um estudo.</p>
      <h2>A ferritina sozinha não chega</h2>
      <p>A ferritina é uma proteína de fase aguda: sobe com inflamação, infecção ou excesso de peso, e pode dar um valor tranquilizador com as reservas vazias. A saturação de transferrina mostra que percentagem do ferro está a ser efectivamente transportada: abaixo de 20 por cento, os tecidos já estão em falta. A PCR diz se a ferritina está inflada. O hemograma com VGM mostra se o défice já afectou a produção.</p>
      <h2>Ferritina baixa sem anemia: trata-se?</h2>
      <p>Sim. Se a ferritina está baixa, trato de a subir, mesmo com a hemoglobina normal. Há ensaios em mulheres cansadas, sem anemia e com ferritina abaixo de 50, em que o ferro reduziu o cansaço mais do que o placebo. Não vejo razão para esperar pela anemia.</p>
      <p>Aponto para 70 ng/mL. É o meu critério clínico, e convém dizê-lo, porque as orientações internacionais não concordam num alvo único.</p>
      <p>Conta com meses. Num dos ensaios, com 80 mg de ferro por dia, a ferritina subiu em 12 semanas cerca de 11 µg/L a mais do que com placebo. Quem tolera mal o ferro pode tomá-lo em dias alternados: para a mesma quantidade total, a ferritina sobe o mesmo e há menos queixas digestivas, mas demora o dobro do tempo.</p>
      <p>Antes de tomares ferro, convém ter a ferritina e a saturação de transferrina avaliadas. Ferro a mais também faz mal.</p>
      <p>Fontes: Verdon et al., BMJ, 2003; Vaucher et al., CMAJ, 2012; von Siebenthal et al., eClinicalMedicine, 2023.</p>
      <h2>De onde vem a falta de ferro</h2>
      <p>Se não se encontra a causa, a ferritina volta a descer.</p>
      <p>Antes da menopausa, começo pela menstruação, que é a explicação mais provável. Depois vejo o aparelho digestivo: doença celíaca, gastrite, <em>Helicobacter pylori</em>, cirurgia bariátrica, uso prolongado de protetores gástricos. Também se pode perder sangue pelo estômago ou pelo intestino sem dar por isso, por exemplo com anti-inflamatórios.</p>
      <p>Pergunto o que comes. Pouca carne ou peixe e dietas restritivas pesam, tal como o café ou o chá às refeições.</p>
      <p>E há o cobre, de que quase ninguém fala. As enzimas que passam o ferro do intestino e das reservas para o sangue precisam dele, e sem cobre suficiente o ferro pode estar lá e não ser usado. Avalio o cobre e a ceruloplasmina quando a resposta ao ferro fica aquém do esperado, depois de cirurgia bariátrica, em doenças que afetam a absorção, ou em quem toma zinco em dose alta há muito tempo. Avalia-se também a PCR, porque a inflamação faz subir os dois e pode esconder a falta. Não tomes cobre por rotina: em excesso é tóxico para o fígado, e na doença de Wilson está contraindicado.</p>
      <p>Sangue nas fezes, hemorragia depois da menopausa ou ferritina baixa depois da menopausa: vai ao médico sem demora.</p>
      <p>Fontes: Snook et al., Gut, 2021; Vashchenko e MacGillivray, Nutrients, 2013; Myint et al., Annals of Hematology, 2018.</p>
      <h2>Porque é que a ferritina baixa imita o hipotiroidismo</h2>
      <p>A tiroide produz sobretudo T4, a forma de reserva, e o corpo tem de a converter em T3, a forma activa. Essa conversão precisa de ferro, e a própria peroxidase tiroideia é uma enzima que depende de ferro. Com ferritina baixa a conversão fica comprometida: frio, cansaço, queda de cabelo, obstipação e pensamento lento, com um TSH perfeitamente normal.</p>
      <h2>Quando a ferritina não sobe com suplementação</h2>
      <p>Fazer suplementação correctamente durante três meses ou mais e a ferritina não subir raramente é falta de ferro na alimentação. Ou há uma perda contínua que ninguém contabilizou, e nas mulheres a causa mais frequente é ginecológica (miomas, pólipos, endometriose), ou há um problema de absorção.</p>
    `,
    faq: [
      {
        q: "Posso ter sintomas de ferritina baixa com hemoglobina normal?",
        a: "Sim. A hemoglobina mede o ferro em circulação, enquanto a ferritina mede as reservas disponíveis para uso celular. É possível ter hemoglobina normal e ferritina baixa: os exames convencionais não identificam anemia, mas o corpo já está a funcionar com reservas insuficientes.",
      },
      {
        q: "Que sintomas pode causar a ferritina baixa?",
        a: "Os sintomas frequentes incluem fadiga persistente mesmo após descanso adequado, queda de cabelo difusa, intolerância ao frio nas extremidades, dificuldade de concentração e nevoeiro mental, recuperação lenta após exercício, palpitações com esforço moderado e unhas frágeis ou quebradiças.",
      },
      {
        q: "Qual é o valor ideal de ferritina para uma mulher?",
        a: "O intervalo funcional que uso na prática clínica situa-se entre 70 e 120 ng/mL. O 70 é o meu critério clínico, apoiado em Rushton (Clin Exp Dermatol, 2002), que o recomenda em mulheres com queda de cabelo. O laboratório considera normal qualquer valor acima de 10 ng/mL, o que é um limiar de ausência de anemia e não de suficiência. Entre 50 e 70 muitas mulheres já têm sintomas, abaixo de 50 o défice funcional é comum, e abaixo de 30 as reservas são insuficientes.",
      },
      {
        q: "Porque é que tenho ferritina baixa se como bem?",
        a: "As causas mais comuns em mulheres incluem perdas menstruais abundantes, absorção reduzida (permeabilidade intestinal, hipocloridria ou dieta pobre em ferro biodisponível), stress crónico (o cortisol interfere com a absorção e utilização do ferro), inflamação crónica (a hepcidina sequestra o ferro nos depósitos), gravidez e pós-parto, e dietas restritivas.",
      },
      {
        q: "Que outros valores devo pedir além da ferritina?",
        a: "A saturação de transferrina é o mais importante e o que mais falta nas análises que recebo: abaixo de 20 por cento, os tecidos já estão em falta mesmo com ferritina aparentemente aceitável. Vale também pedir PCR, porque a inflamação faz a ferritina subir e pode dar um valor falsamente tranquilizador, e o hemograma completo com VGM.",
      },
      {
        q: "Porque é que a ferritina baixa causa sintomas se a hemoglobina está normal?",
        a: "Porque o corpo raciona. Quando as reservas descem, retira ferro dos músculos, da tiroide, do folículo piloso e do cérebro para proteger a produção de glóbulos vermelhos. O hemograma continua normal enquanto tudo o resto começa a falhar. A anemia é o último degrau, não o primeiro.",
      },
      {
        q: "Porque é que a ferritina baixa imita o hipotiroidismo?",
        a: "A tiroide produz sobretudo T4, a forma de reserva, e o corpo tem de a converter em T3, a forma activa. Essa conversão precisa de ferro, e a própria peroxidase tiroideia depende de ferro para funcionar. Com ferritina baixa, a conversão fica comprometida: frio, cansaço, queda de cabelo, obstipação e pensamento lento, com TSH normal.",
      },
      {
        q: "E se a ferritina não subir com suplementação?",
        a: "Se fizeres suplementação correctamente durante três meses ou mais e a ferritina não subir de forma significativa, raramente é falta de ferro na alimentação. Ou há uma perda contínua que ninguém contabilizou, e nas mulheres a causa mais frequente é ginecológica (miomas, pólipos, endometriose), ou há um problema de absorção. Este é um cenário que exige investigação médica.",
      },
      {
        q: "A ferritina baixa pode afectar a tiróide?",
        a: "A combinação de ferritina baixa com TSH elevado é um padrão frequente em disfunção tiroideia subclínica. Por isso, a ferritina raramente deve ser avaliada isoladamente: o padrão mais informativo inclui a combinação com outros biomarcadores, como TSH, VGM, PCR e vitamina D.",
      },
    ],
  },
  {
    path: "/vitamina-d-valores-funcionais",
    title:
      "Vitamina D Baixa: Valores Funcionais e Sintomas | Catarina Veiga",
    description:
      "Vitamina D dentro dos valores normais mas com fadiga e infecções frequentes? Descobre a diferença entre valores laboratoriais e funcionais.",
    h1: "Vitamina D baixa: o que os valores laboratoriais não explicam",
    intro:
      "A maioria da população portuguesa tem vitamina D insuficiente, mas os valores considerados normais podem ainda assim ser insuficientes para função fisiológica óptima.",
    faq: [
      {
        q: "Ter vitamina D acima de 20 ng/mL é suficiente?",
        a: "O laboratório considera suficiente qualquer valor acima de 20 ng/mL, mas esse limiar foi definido para prevenir raquitismo, não para garantir função óptima. O intervalo funcional associado a função imune e hormonal óptima situa-se entre 50 e 80 ng/mL, e valores entre 30 e 49 são frequentemente insuficientes em contexto clínico.",
      },
      {
        q: "Que sintomas pode causar a vitamina D insuficiente?",
        a: "Os sintomas frequentes incluem fadiga persistente sem causa aparente, infecções respiratórias frequentes, dores musculares ou ósseas difusas, alterações do humor (incluindo depressão sazonal), nevoeiro mental, queda de cabelo, cicatrização lenta e agravamento de condições autoimunes.",
      },
      {
        q: "Porque tenho vitamina D baixa se vivo em Portugal?",
        a: "Mesmo em clima mediterrânico, a exposição solar insuficiente nos meses de inverno, combinada com trabalho em interior, torna o défice extremamente comum. A melanina e o protector solar reduzem a síntese cutânea, a permeabilidade intestinal pode comprometer a absorção, e na obesidade a vitamina D fica sequestrada no tecido adiposo.",
      },
      {
        q: "A vitamina D é uma vitamina ou uma hormona?",
        a: "Tecnicamente, é uma hormona esteróide. É produzida pela pele mediante exposição solar e activa receptores em praticamente todos os tecidos: sistema imune, músculo, osso, cérebro e tiróide.",
      },
      {
        q: "A vitamina D baixa está ligada a outros desequilíbrios?",
        a: "Sim, há padrões combinados relevantes: vitamina D baixa com TSH elevado é uma associação frequente em disfunção tiroideia, com ferritina baixa forma um padrão de deplecção múltipla em fadiga crónica, com PCR elevada pode amplificar inflamação sistémica, e com insulina elevada associa-se a resistência à insulina.",
      },
    ],
  },
  {
    path: "/insulina-jejum-o-que-significa",
    title:
      "Insulina em jejum (insulinemia): valores e o que significa | Catarina Veiga",
    description:
      "Insulina em jejum elevada com glicose normal? Descobre o que a hiperinsulinemia significa antes de um diagnóstico de pré-diabetes.",
    h1: "Insulina em jejum elevada: o marcador que aparece anos antes do diagnóstico",
    intro:
      "A glicose pode estar normal enquanto a insulina já está elevada há anos. Este padrão é um dos sinais mais precoces de resistência metabólica.",
    // Mesmo motivo da pagina da ferritina: os rastreadores de IA muitas vezes
    // nao executam JavaScript, e sem isto o mecanismo era invisivel para eles.
    // Testado a 5 out no Modo IA do Google: a resposta reproduz esta tese por
    // inteiro (laboratorial 2 a 25 contra ideal, HOMA-IR, "anos antes da
    // glicose") e cita a Tua Saude, a Drogasil e um reel de 48 segundos.
    extraHtml: `
      <h2>Porque é que a glicose continua normal</h2>
      <p>A glicose em jejum é o resultado, não a causa. Enquanto o pâncreas conseguir produzir insulina suficiente, a glicose mantém-se dentro do normal. O esforço não aparece no valor da glicose: aparece na quantidade de insulina que foi precisa para o conseguir. É por isso que a insulina sobe anos antes de a glicose se alterar.</p>
      <h2>Porquê 5, e não 25</h2>
      <p>O laboratório considera normal qualquer valor entre 2 e 25 µIU/mL, um limite definido para identificar doença e não esforço metabólico. O intervalo funcional que uso é de 2 a 5 µIU/mL. Há trabalho publicado que o acompanha: abaixo de 5 µIU/mL associa-se a menor risco cardiovascular e a menor mortalidade por todas as causas. Outras clínicas funcionais trabalham com 2 a 6 ou 2 a 8.</p>
      <h2>A insulina sozinha não chega</h2>
      <p>Glicose em jejum pedida ao mesmo tempo, sem o que não se calcula nada. HOMA-IR, que cruza as duas e traduz o esforço num só número: o limiar convencional de resistência à insulina é 2,5 e na leitura funcional procura-se bastante abaixo. Triglicéridos e HDL, que se alteram antes da glicose. HbA1c como contraponto dos últimos três meses.</p>
    `,
    faq: [
      {
        q: "Posso ter insulina elevada com glicose normal?",
        a: "Sim, e é um dos padrões mais precoces de resistência metabólica: chama-se hiperinsulinemia compensatória. A glicose pode estar normal enquanto o pâncreas já trabalha em excesso para a manter controlada. Este padrão pode preceder um diagnóstico de diabetes tipo 2 por uma década.",
      },
      {
        q: "Qual é o valor ideal de insulina em jejum?",
        a: "O intervalo funcional situa-se entre 2 e 5 µIU/mL, associado a boa sensibilidade celular à insulina. Valores acima de 5 a 7 já podem indicar resistência metabólica, e acima de 10 trata-se de hiperinsulinemia franca, com risco cardiovascular associado.",
      },
      {
        q: "Que sintomas pode dar a insulina elevada?",
        a: "Os sintomas frequentes incluem fadiga pós-prandial (cansaço a seguir às refeições), cravings intensos de açúcar ou hidratos, dificuldade em perder peso apesar de dieta controlada, peso concentrado na zona abdominal, nevoeiro mental após refeições, fome intensa poucas horas após comer e irritabilidade quando não come.",
      },
      {
        q: "Porque é que o exame de glicose não detecta o problema?",
        a: "Porque a glicose pode mascarar o problema durante anos. O intervalo laboratorial da insulina (2 a 25 µIU/mL) é muito amplo e está focado em diabetes manifesta, não em resistência inicial. A monitorização precoce da insulina em jejum permite prevenir a progressão para pré-diabetes.",
      },
      {
        q: "A insulina elevada está associada a outros marcadores alterados?",
        a: "Sim, há padrões combinados relevantes: insulina elevada com triglicéridos altos é a síndrome metabólica clássica, com vitamina D baixa associa-se a resistência à insulina, e com PCR elevada reflecte a coexistência frequente de inflamação e resistência metabólica.",
      },
    ],
  },
  {
    path: "/tsh-normal-mas-com-sintomas",
    title:
      "Tiroide com TSH Normal Mas Com Sintomas: Leitura Funcional | Catarina Veiga",
    description:
      "Tiroide lenta com TSH 'normal'? Fadiga, frio e queda de cabelo apesar de análises normais. O que a medicina funcional vê nos intervalos do laboratório.",
    h1: "Tiroide com TSH normal mas com sintomas: o que a leitura funcional explica",
    intro:
      "O intervalo laboratorial aceita valores até 4.5 mUI/L como normais. Em medicina funcional, valores acima de 2.0 já podem associar-se a lentificação metabólica.",
    extraHtml: `<p style="margin-top:24px;line-height:1.6">Um dos mecanismos mais subestimados é a conversão de T4 em T3: podes ter TSH e T4 normais e ainda assim pouca hormona ativa nas células. <a href="/blog/conversao-t4-t3-tsh-normal-cansada" style="color:#4A5957">Explico o mecanismo completo neste artigo</a>, incluindo o papel do selénio, do ferro e do T3 reverso.</p>`,
    faq: [
      {
        q: "TSH normal exclui problemas de tiroide?",
        a: "Não necessariamente. O intervalo laboratorial aceita valores até 4.5 mUI/L como normais, mas em medicina funcional valores acima de 2.0 já podem associar-se a lentificação metabólica, sobretudo em mulheres com sintomas como fadiga, frio ou queda de cabelo.",
      },
      {
        q: "Qual é o intervalo funcional do TSH?",
        a: "O intervalo funcional associado a função tiroideia óptima situa-se entre 0.5 e 2.0 mUI/L. A zona cinzenta entre 2.0 e 4.5 mUI/L é frequentemente relevante em mulheres sintomáticas e merece avaliação em contexto clínico.",
      },
      {
        q: "Que sintomas posso ter com TSH dentro do normal?",
        a: "Os sintomas frequentes de hipotiroidismo subclínico incluem fadiga persistente (especialmente de manhã), intolerância ao frio, aumento de peso sem alteração da dieta, queda de cabelo difusa, pele seca, obstipação crónica, nevoeiro mental, ciclo menstrual irregular e humor baixo sem causa aparente.",
      },
      {
        q: "Porque é que a tiroide é tão sensível em mulheres?",
        a: "A função tiroideia é influenciada por estrogénio, cortisol, ferro, vitamina D e estado inflamatório: factores que flutuam ao longo do ciclo menstrual, gravidez, pós-parto e perimenopausa. Um défice de ferro, por exemplo, compromete a conversão de T4 em T3.",
      },
    ],
  },
  // Perimenopausa: sintomas · criada na Fase 2 da auditoria SEO (2026-08-24),
  // a consulta de maior volume do territorio nao tinha pagina propria.
  {
    path: "/perimenopausa-sintomas",
    title:
      "Sintomas da Perimenopausa: 10 Sinais e Porque as Análises Dão Normais | Catarina Veiga",
    description:
      "Acordar às 4h, ciclos a mudar, ansiedade nova, calores, memória que falha. Os sintomas da perimenopausa explicados, e porque as análises podem dar normais.",
    h1: "Sintomas da perimenopausa: o que é normal, o que merece investigação",
    intro:
      "A perimenopausa é a transição que antecede a menopausa e pode durar vários anos. A primeira hormona a cair é a progesterona, por isso os primeiros sintomas raramente são calores: são sono frágil, ansiedade nova e ciclos que mudam.",
    faq: [
      {
        q: "Quando começa a perimenopausa e quanto tempo dura?",
        a: "Tipicamente começa depois dos 40 anos, embora possa começar antes, e prolonga-se por vários anos até à menopausa, que se confirma após doze meses sem menstruação. Não é um interruptor, é uma transição gradual: as hormonas flutuam, com meses melhores e meses piores. Muitas mulheres passam os primeiros anos desta fase sem que ninguém lhe ponha o nome certo, porque os sintomas iniciais, sono frágil, ansiedade nova, ciclos ligeiramente diferentes, são atribuídos ao stress ou à idade. Reconhecer a fase pelo que ela é muda a forma de investigar e de tratar.",
      },
      {
        q: "Posso estar em perimenopausa com análises normais?",
        a: "Sim, e é a situação mais comum. As hormonas na perimenopausa flutuam de semana para semana e até de dia para dia, por isso uma análise feita num único dia apanha apenas uma fotografia de um filme inteiro. A orientação clínica britânica (NICE, guideline NG23) recomenda que, em mulheres com mais de 45 anos, a perimenopausa seja identificada pelos sintomas e pela história clínica, sem análises hormonais de rotina, precisamente porque valores flutuantes confundem mais do que esclarecem. As análises continuam a ser úteis para o resto do quadro: ferritina, tiroide, insulina e vitamina D lidas em conjunto.",
      },
      {
        q: "Quais são os sintomas mais comuns da perimenopausa?",
        a: "Os que vejo com mais frequência em consulta: acordar entre as 3h e as 5h da manhã em alerta; ciclos mais curtos, mais longos ou mais imprevisíveis; uma SPM que piorou, com a semana antes do período a tornar-se difícil; ansiedade que não existia; calores e suores noturnos; névoa mental e memória que falha; peso que não mexe apesar de comeres como sempre; e cansaço que o sono não resolve. Juntam-se por vezes libido em baixo, pele seca, queda de cabelo e dores articulares matinais. Nenhum sintoma isolado define a fase: é o conjunto, e a idade, que contam a história.",
      },
      {
        q: "Preciso de medir as hormonas para confirmar?",
        a: "Na maioria dos casos, depois dos 45 anos, não: o diagnóstico é clínico, feito pela história e pelos sintomas, como recomenda a guideline NICE NG23. Medições hormonais pontuais podem ter interesse em situações específicas, por exemplo antes dos 45 anos ou para excluir outras causas, mas um valor isolado de FSH ou estradiol num único dia não confirma nem exclui a perimenopausa. Mais útil do que perseguir um número hormonal é avaliar o que explica os sintomas: ferritina, função tiroideia, glicemia e insulina, vitamina D, sono e carga de stress, lidos em conjunto.",
      },
      {
        q: "Quando devo falar com um médico em vez de esperar?",
        a: "Sempre que houver sinais que exigem avaliação médica: sangramentos muito abundantes ou prolongados, sangramento depois de mais de um ano sem menstruação, dor incaracterística ou qualquer sintoma agudo que te preocupe.",
      },
    ],
  },
  {
    path: "/fadiga-exames-normais",
    title:
      "Fadiga com Exames Normais: A Quem Recorrer e o Que Investigar | Catarina Veiga",
    description:
      "Sem energia e cansada mas os exames dão normais? A quem recorrer, porque acontece e o que a medicina funcional investiga quando te dizem que está tudo bem.",
    h1: "Fadiga com exames normais: a quem recorrer e o que investigar",
    intro:
      "É uma das queixas mais frequentes em medicina, e uma das mais frustrantes. Os exames estão normais, mas o cansaço persiste.",
    faq: [
      {
        q: "A quem posso recorrer se os exames dão normais mas continuo cansada?",
        a: "Quando a medicina convencional considera os exames normais mas o cansaço persiste, a medicina funcional integrativa é uma via: relê as análises que já tens com intervalos funcionais, investiga padrões entre biomarcadores e procura a causa em vez de gerir o sintoma. É este o trabalho que faço com mulheres cansadas há anos, sem energia e sem respostas.",
      },
      {
        q: "Porque continuo cansada se os meus exames estão normais?",
        a: "Porque os intervalos laboratoriais de referência são definidos pela distribuição estatística da população, não pelos valores associados a função energética óptima. Um valor pode estar dentro do intervalo normal e ainda assim ser insuficiente para as necessidades fisiológicas individuais.",
      },
      {
        q: "Que valores devo olhar com mais atenção quando há fadiga?",
        a: "Os padrões biomarcadores mais frequentes em fadiga inexplicada incluem ferritina baixo-normal (20 a 50 ng/mL), TSH elevado-normal (2.5 a 4.0 mUI/L), vitamina D insuficiente (20 a 40 ng/mL), vitamina B12 baixo-normal (200 a 400 pg/mL), insulina em jejum elevada (acima de 7 µIU/mL) e PCR elevada (acima de 1 mg/L).",
      },
      {
        q: "Qual é a diferença entre intervalos laboratoriais e funcionais?",
        a: "Os intervalos convencionais são populacionais: baseiam-se na distribuição estatística, focam-se na ausência de doença e olham para valores isolados sem contexto. Os intervalos funcionais baseiam-se em valores associados a energia e vitalidade, investigam padrões e consideram a relação entre biomarcadores e sistemas.",
      },
    ],
  },
  {
    path: "/segunda-opiniao-analises-normais",
    title:
      "Segunda Opinião Sobre Análises Normais: Quando Faz Sentido | Catarina Veiga",
    description:
      "Análises dadas como normais mas sintomas que continuam? O que muda numa segunda leitura, que exames levar, quando faz sentido pedir e o que esperar.",
    h1: "Segunda opinião sobre análises normais: quando faz sentido",
    intro:
      "Foste informada de que está tudo normal e os sintomas continuam. Uma segunda leitura não é repetir exames: é interpretar os que já tens com outra pergunta. A leitura convencional pergunta se existe doença detectável; a leitura funcional pergunta se estes valores explicam os sintomas e são compatíveis com função óptima.",
    faq: [
      {
        q: "Vale a pena pedir uma segunda opinião sobre análises que já foram dadas como normais?",
        a: "Vale, sobretudo quando os sintomas são persistentes e afectam a qualidade de vida. Uma segunda leitura não implica repetir exames: implica interpretar os mesmos resultados com intervalos funcionais e olhar para os padrões entre os valores. Ferritina de 25 ng/mL, TSH de 3.8 mUI/L e vitamina D de 28 ng/mL são individualmente normais e, em conjunto, explicam frequentemente anos de fadiga.",
      },
      {
        q: "Uma segunda opinião significa repetir todas as análises?",
        a: "Não. O ponto de partida são as análises que já tens, incluindo as de anos anteriores. Só se justifica pedir novos exames quando falta um marcador relevante que nunca foi doseado, como ferritina, insulina em jejum, vitamina D ou PCR, ou quando os resultados existentes já têm mais de um ano.",
      },
      {
        q: "Que análises devo levar a uma segunda leitura?",
        a: "Leva tudo o que tiveres, mesmo o que parecer antigo ou irrelevante: hemograma completo, ferro e ferritina, função tiroideia, vitamina D, vitamina B12, glicose e insulina, perfil lipídico, PCR e qualquer painel hormonal. O histórico de vários anos vale mais do que uma colheita isolada, porque mostra a direcção em que os valores se movem.",
      },
      {
        q: "Isto contradiz o que o meu médico disse?",
        a: "Não. A leitura convencional responde a uma pergunta legítima e diferente: existe doença detectável? Uma segunda leitura funcional responde a outra: estes valores explicam os sintomas e são compatíveis com função óptima? As duas coexistem, e a leitura clínica oficial das análises continua a ser da responsabilidade médica.",
      },
      {
        q: "Que resultado posso esperar de uma segunda opinião?",
        a: "O resultado esperado é clareza, não um diagnóstico novo. Sais com hipóteses explicitadas, prioridades definidas e próximos passos concretos, incluindo, quando se justifica, a indicação de que a investigação deve seguir por via médica.",
      },
      {
        q: "E se a segunda leitura não encontrar nada?",
        a: "É um desfecho possível e é informação útil. Nem todos os sintomas têm tradução laboratorial, e nesse caso a investigação desloca-se para sono, carga de stress, alimentação, ciclo e outros factores que não aparecem numa análise ao sangue.",
      },
    ],
  },
  {
    path: "/testemunhos",
    title: "Testemunhos: o que dizem as pacientes | Catarina Veiga",
    description:
      "Avaliações reais de mulheres acompanhadas em medicina funcional integrativa. Fadiga, sono, hormonas e exames normais: o que mudou, por palavras delas.",
    h1: "O que dizem as mulheres que já passaram por aqui",
    intro:
      "Avaliações reais, publicadas no Google, reproduzidas aqui sem alterações. A maioria descreve a mesma coisa: anos a ouvir que estava tudo normal, até alguém olhar para o conjunto.",
    extraHtml: testemunhosHtml,
  },
  {
    path: "/medicina-funcional",
    title: "Medicina Funcional: Quando os Exames Dão Tudo Normal",
    description:
      "Os teus exames estão normais mas os sintomas continuam. A medicina funcional investiga as causas que os valores de referência standard não mostram.",
    h1: "Medicina Funcional: o que é e quando pode ajudar",
    intro:
      "A medicina funcional é uma abordagem clínica que investiga as causas raiz de sintomas persistentes, especialmente quando os exames parecem normais.",
    extraHtml: `<p style="margin-top:24px;line-height:1.6"><a href="/medicina-funcional-vs-convencional" style="color:#4A5957">Medicina funcional vs medicina convencional: a comparação lado a lado</a></p>`,
    faq: [
      {
        q: "O que é medicina funcional integrativa?",
        a: "É uma abordagem clínica que combina investigação de causas raiz com intervenções baseadas em evidência: nutrição terapêutica, modulação do estilo de vida, suplementação dirigida e colaboração com medicina convencional quando necessário.",
      },
      {
        q: "Quando faz sentido procurar medicina funcional?",
        a: "Faz sentido quando os sintomas persistem apesar de os exames serem considerados normais, quando já passaste por várias consultas sem obter uma explicação, ou quando as queixas (fadiga, sono, hormonas, digestão, peso) aparecem em conjunto e são tratadas isoladamente. É a situação mais comum em perimenopausa.",
      },
      {
        q: "Medicina funcional tem base científica?",
        a: "Sim. Utiliza os mesmos exames laboratoriais e os mesmos princípios fisiológicos da medicina convencional, com uma interpretação mais detalhada e uma abordagem sistémica.",
      },
      {
        q: "Existe consulta presencial ou é tudo online?",
        a: "Trabalho exclusivamente em formato online. As consultas por videochamada permitem o mesmo nível de detalhe clínico com flexibilidade total de horário e localização, em Portugal e no estrangeiro.",
      },
      {
        q: "Quanto custa uma consulta de medicina funcional?",
        a: "A consulta inicial dura 90 minutos, em telemedicina, e o valor é indicado na página de marcação. Inclui revisão do histórico clínico e dos exames que já tens, com hipóteses, prioridades e próximos passos concretos no final.",
      },
    ],
  },
  {
    path: "/medicina-funcional-vs-convencional",
    title: comparacao.title,
    description: comparacao.description,
    h1: comparacao.h1,
    intro: comparacao.shortAnswer,
    extraHtml: comparacaoHtml,
    faq: comparacao.faq,
  },
  {
    path: "/pequenos-almocos-ricos-em-proteina",
    title:
      "Pequeno-almoço proteico: ideias rápidas e quanta proteína | Catarina Veiga",
    description:
      "O que é um pequeno-almoço proteico, porquê 25 a 30 g de proteína e 6 opções práticas. Menos cravings, mais energia estável e saciedade, especialmente na perimenopausa.",
    h1: "Pequenos-almoços ricos em proteína: porquê, quanto e o que comer",
    intro:
      "Um pequeno-almoço proteico, com 25 a 30 g de proteína, estabiliza a glicemia, reduz cravings e apoia a produção hormonal: impacto directo na energia, no peso e na clareza mental ao longo do dia.",
    faq: [
      {
        q: "Quanta proteína devo comer ao pequeno-almoço?",
        a: "O valor ideal para a maioria das mulheres adultas situa-se entre 25 e 30 g de proteína. Esta quantidade activa de forma eficaz as hormonas de saciedade e contribui para a estabilização da glicemia ao longo da manhã.",
      },
      {
        q: "Como chegar a 30 g de proteína ao pequeno-almoço sem ovos?",
        a: "Combinando duas fontes: 170 g de skyr com 2 colheres de sopa de sementes de cânhamo e nozes dá cerca de 25 g; um batido com 200 ml de leite, uma dose de proteína whey e manteiga de amendoim passa os 30 g. Queijo cottage, requeijão e salmão fumado também ajudam.",
      },
      {
        q: "E sem lacticínios?",
        a: "Tofu firme mexido (cerca de 12 a 15 g por 100 g), bebida de soja (cerca de 6 g por 200 ml), proteína de ervilha ou de arroz em pó, sementes de cânhamo e manteiga de amendoim. Um batido com bebida de soja, uma dose de proteína vegetal e manteiga de amendoim chega aos 30 g.",
      },
      {
        q: "O que acontece se o meu pequeno-almoço não tiver proteína suficiente?",
        a: "Um pequeno-almoço pobre em proteína e rico em hidratos simples gera um pico de glicemia seguido de uma quebra rápida, o que se traduz em fome, irritabilidade, cravings e nevoeiro mental antes do almoço.",
      },
      {
        q: "Os ovos são uma boa fonte de proteína ao pequeno-almoço?",
        a: "Sim. Dois ovos inteiros fornecem cerca de 12 a 14 g de proteína, além de colina, vitamina D e gorduras saudáveis. Combinados com queijo, sementes ou salmão fumado, atingem facilmente os 25 g recomendados.",
      },
      {
        q: "Posso usar proteína em pó ao pequeno-almoço?",
        a: "Sim, é uma opção prática. A proteína whey ou a proteína de arroz e ervilha (para quem evita lacticínios) podem ser adicionadas a batidos, panquecas ou overnight oats sem alterar o sabor de forma significativa.",
      },
      {
        q: "O que comer ao pequeno-almoço na perimenopausa?",
        a: "Na perimenopausa, a resistência à insulina tende a aumentar e a massa muscular a diminuir. Um pequeno-almoço com 25 a 30 g de proteína, gordura saudável e fibra é uma das intervenções alimentares mais simples e eficazes para estabilizar energia e hormonas.",
      },
    ],
  },
  // Main site pages
  {
    // Página Sobre (06/10/2026): sobre a Catarina, não sobre a paciente. A ficha
    // factual e as perguntas vão no HTML estático para os rastreadores de IA,
    // que foi o que faltou na tabela de especialistas do ChatGPT (coluna
    // "Perfil" vazia). Cédulas só com números e lei: as áreas ficam fora.
    path: "/sobre",
    title: "Sobre a Catarina Veiga · Medicina funcional integrativa",
    description:
      "Catarina Veiga, medicina funcional integrativa em Parede, Cascais e online. Para mulheres a quem disseram que está tudo normal.",
    h1: "Olá, sou a Catarina Veiga.",
    intro:
      "Leio dados biológicos complexos e transformo-os em decisões claras, para mulheres a quem disseram que está tudo normal. Fiz o caminho da medicina funcional primeiro como paciente, depois como estudante, e hoje como praticante.",
    extraHtml: `
      <h2>O meu porquê</h2>
      <p>Aos 36 anos rompi um menisco e tive de ser operada. Nas análises da consulta de anestesiologia, a ferritina estava a 8 ng/mL e a hemoglobina a 11,5 g/dL. Perguntei. A resposta foi: é normal, não tome ferro. O pós-operatório que devia durar 15 dias durou sete meses, quase imobilizada, com uma cicatrização lentíssima. Só mais tarde soube que não era normal: pelos valores ótimos com que hoje trabalho, a ferritina de uma mulher devia estar entre 70 e 120, e só acima de 13,5 de hemoglobina se pode dizer que não há anemia. Comecei a procurar respostas e encontrei a área pela qual me apaixonei: a bioquímica sanguínea, a linguagem das células.</p>
      <p>Por volta dos 40 anos comecei a ter sinais que me faziam sentir que não era eu. Fui diagnosticada com TDAH, que se intensificou muito com a entrada na perimenopausa. Foi aí que decidi sair do mundo corporativo e abrir a minha prática, online, com pessoas de todo o mundo: um espaço seguro para mulheres que não têm medo de questionar o convencional e procuram respostas mais profundas.</p>
      <h2>Em resumo</h2>
      <p><strong>Prática.</strong> Medicina funcional integrativa, em consulta online e em Parede, Cascais. Primeira consulta de 90 minutos.</p>
      <p><strong>Formação.</strong> Pós-graduações em Bioquímica Sanguínea e em Nutrição Funcional (Faculdade de Saúde Avançada). Formação em Modulação Intestinal e Microbioma com o Prof. Murilo Pereira (2021). Neurobiologia e Neurociências (University of Chicago, curso online). Pós-graduação em Língua Gestual (NOVA Medical School, 2008 a 2009). Licenciatura de cinco anos em Medicina Tradicional Chinesa (Nanjing University of Chinese Medicine, com a ESMTC, 2000 a 2005).</p>
      <p><strong>Acreditações.</strong> Registered Functional Medicine Practitioner (Regenerus Labs). Registered Practitioner (Nordic Laboratories). Cédulas profissionais da ACSS n.º C-006754 e 0500786, ao abrigo da Lei n.º 71/2013, consultáveis no <a href="https://sgps.min-saude.pt/tnc/public-registry" style="color:#4A5957">registo público</a>.</p>
      <p><strong>Percurso.</strong> Omnos, Reino Unido, 2020 a 2024: consultora científica e, desde 2021, Resident Microbiome Expert; fundadora e Project Manager da Omnos Academy. A Omnos juntou-se à Regenerus Labs em 2023. Autora na IHCAN Magazine (2022). Oradora no <a href="https://longevitymedsummit.com/catarina-veiga/" style="color:#4A5957">Longevity Med Summit</a> (2024) e na live "Como é que a saúde impacta as nossas conversas", gcrew.life (2024).</p>
      <p><strong>Participações.</strong> IHCAN Magazine (2022). Longevity Med Summit, Lisboa (9 de maio de 2024). gcrew.life, live (2 de maio de 2024). osteotalks, Osteoform (outubro de 2024). Omnos Webinar Series, anfitriã (2022): Thomas Olivier: Connecting the Dots; The glass ceiling within you; Women, Health &amp; Tech Panel; Understanding the Omnos Microbiome Test; Nutrition, Physiology, Function &amp; Perception of Health; What is vitamin D; Why men should talk.</p>
      <p><strong>Artigos no omnos.me (arquivados):</strong> How Oestrogen Can Be Connected to The Gut Microbiota with Test Pairing (12 de agosto de 2022, o texto publicado na IHCAN Magazine); What is the first phase of detoxification?; Detoxification Phase 2: what is Conjugation?; Male Hormones.</p>
      <p><strong>Ferramentas.</strong> Leitura de análises com intervalos funcionais. Testes de microbioma (GI360), ácidos orgânicos e hormonas (DUTCH).</p>
      <h2>Que tipo de profissional és?</h2>
      <p>Sou Functional Medicine Practitioner, registada na Regenerus Labs e na Nordic Laboratories, com cédula profissional da ACSS ao abrigo da Lei n.º 71/2013. Trabalho em medicina funcional integrativa: leio análises com intervalos funcionais, cruzo-as com o que sentes e desenho planos de alimentação, suplementação, exercício e regulação do sistema nervoso.</p>
      <h2>O que podes esperar das minhas consultas?</h2>
      <p>Uma primeira consulta de 90 minutos, online, para ouvir a tua história toda. Antes, recebes um questionário com mais de 100 perguntas e envias as análises que já tens. Leio as tuas análises em conjunto, biomarcador a biomarcador, e cruzo-as com o que sentes. Sais com um plano à tua medida, de alimentação, suplementos, exercício e regulação do sistema nervoso.</p>
    `,
  },
  {
    // Pagina de links da bio do Instagram. noindex: e so para a bio.
    path: "/links",
    title: "Links · Catarina Veiga",
    description: "Links de Catarina Veiga: autoavaliação, guias e consulta.",
    h1: "Catarina Veiga",
    intro: "Medicina Funcional · Saúde da Mulher",
    noindex: true,
  },
  {
    // Página da consulta inicial. Sem entrada aqui o Vercel serve o 404
    // estatico, porque o prerender gera um ficheiro por rota conhecida.
    path: "/consulta-inicial",
    title: "Consulta inicial de Medicina Funcional | Catarina Veiga",
    description:
      "Consulta inicial de 90 minutos, online. Para mulheres que já contaram esta história a várias pessoas, ouviram que está tudo normal, e saíram sem explicação nenhuma. Não precisa de ter análises feitas.",
    h1: "A pergunta não é o que tem. É porquê.",
    intro:
      "Para mulheres que já contaram esta história a várias pessoas, ouviram que está tudo normal, e saíram sem explicação nenhuma. Em 90 minutos sai a saber o que se está a passar e por que ordem tratar. Consulta inicial de 90 minutos, online, em Portugal e no estrangeiro.",
  
    // "Quando faz sentido marcar" tambem no HTML estatico: os rastreadores
    // de IA muitas vezes nao executam JavaScript, e sem isto a seccao era
    // invisivel para eles, como aconteceu com a pagina da ferritina.
    // Sem FAQPage aqui: o schema das perguntas vive na homepage, que le o
    // mesmo faq-home.json. Duplicar daria dois FAQPage com o mesmo conteudo.
    extraHtml: `
      <h2>Quando faz sentido marcar</h2>
      <p>A maioria das mulheres que me procura adiou esta consulta durante meses, à espera de um sinal mais claro. O sinal costuma ser este: já contou a história a várias pessoas e continua sem resposta.</p>
      <ul>
        <li>Já ouviu que está tudo normal mais do que uma vez, e continua sem explicação</li>
        <li>Os sintomas duram há meses, e não cedem com descanso nem com férias</li>
        <li>Alguma coisa mudou no último ano e não consegue apontar o quê</li>
        <li>Tem análises feitas e ninguém as leu em conjunto</li>
        <li>Já tentou coisas isoladas, suplementos ou mudanças na alimentação, e nada durou</li>
        <li>Quer perceber o que se passa antes de mudar seja o que for</li>
      </ul>
      <p>Não precisa de se reconhecer em todos. Basta que um ou dois sejam persistentes ou tenham mudado recentemente. Se nada disto se parece consigo, provavelmente ainda não é agora, e isso também é uma resposta útil.</p>
      <h2>Devo esperar mais tempo antes de marcar?</h2>
      <p>Esperar faz sentido quando alguma coisa mudou há poucas semanas e pode ser passageiro. Deixa de fazer sentido quando já contou a mesma história a várias pessoas e continua no mesmo sítio. Não há um número de meses: o que pesa é a persistência, sintomas que não cedem com descanso, com férias ou com mudanças pontuais na alimentação.</p>
    `,
  },
  {
    path: "/metodo",
    title: "O Método · Catarina Veiga · Saúde Hormonal Feminina",
    description:
      "Abordagem clínica integrativa que investiga as causas raiz dos teus sintomas. Não tratar sintomas — corrigir o que os causa.",
    h1: "O Método",
    intro:
      "Uma abordagem clínica integrativa que investiga as causas raiz dos teus sintomas.",
  },
  {
    path: "/blog",
    title: "Blog · Catarina Veiga · Saúde Hormonal Feminina",
    description:
      "Artigos sobre saúde hormonal feminina, perimenopausa, ferritina, vitamina D, tiróide e medicina funcional. Informação baseada em evidência.",
    h1: "Blog — Saúde Hormonal Feminina",
    intro:
      "Artigos sobre saúde hormonal, perimenopausa e medicina funcional integrativa.",
  },
  {
    path: "/recursos",
    // Titulo, descricao e h1 iguais aos da pagina React (src/pages/Recursos.tsx):
    // antes o HTML estatico dizia uma coisa e a pagina montada outra.
    title: "Compreender as Tuas Análises e Sintomas | Catarina Veiga — Medicina Funcional",
    description:
      "Artigos educativos sobre biomarcadores como ferritina, TSH, insulina e vitamina D. Descobre porque podes ter sintomas mesmo com análises normais.",
    h1: "Compreender as Tuas Análises e Sintomas",
    intro:
      "Ferramentas e recursos gratuitos para compreenderes melhor a tua saúde hormonal.",
  },
  {
    path: "/avaliacao",
    title: "Autoavaliação gratuita de análises | Catarina Veiga",
    description:
      "Autoavaliação gratuita: mais de 15 biomarcadores lidos com intervalos funcionais, para chegares à consulta com perguntas estruturadas.",
    h1: "Autoavaliação gratuita de análises",
    intro:
      "Os teus exames estão normais. O teu corpo não. Autoavaliação gratuita com mais de 15 biomarcadores lidos com intervalos funcionais. Ajuda-te a chegar à consulta — comigo ou com o teu médico — com perguntas estruturadas.",
    // A ferramenta so existe com JavaScript. Este texto descreve o que la
    // esta (passos, sistemas e biomarcadores de src/pages/Avaliacao.tsx), para
    // o HTML estatico nao ficar com 60 palavras. Atualizar se a lista mudar.
    extraHtml: `<h2 style="font-size:1.4rem;line-height:1.3;margin:40px 0 8px">Como funciona</h2><p style="line-height:1.6">Demora menos de 2 minutos. Indicas os teus objetivos e o teu perfil, introduzes os valores das análises que já tens e recebes uma leitura funcional de cada valor, organizada por sistema, com os próximos passos.</p><h2 style="font-size:1.4rem;line-height:1.3;margin:40px 0 8px">Que análises podes introduzir</h2><ul style="line-height:1.7"><li><strong>Ferro e energia:</strong> hemoglobina, ferritina, ferro sérico, transferrina e saturação de transferrina.</li><li><strong>Tiróide:</strong> TSH, T3 livre e T4 livre.</li><li><strong>Metabolismo glicémico:</strong> glicose em jejum e insulina em jejum.</li><li><strong>Inflamação:</strong> PCR, homocisteína e velocidade de sedimentação.</li><li><strong>Metabolismo:</strong> vitamina D, vitamina B12 e ácido fólico.</li><li><strong>Eixo do stress:</strong> cortisol da manhã e DHEA-S.</li></ul><p style="line-height:1.6">Não precisas de ter todos os valores: a leitura faz-se com os que tiveres. Se ainda não fizeste análises, a <a href="/consulta-inicial" style="color:#4A5957">consulta inicial</a> não exige nenhuma. Para perceber cada valor em detalhe, vê a <a href="/recursos" style="color:#4A5957">biblioteca</a>.</p>`,
  },
  {
    path: "/v2",
    title: "Catarina Veiga | Saúde Feminina Integrada",
    description:
      "Preview homepage v2 · foundation editorial premium. Não indexar.",
    h1: "Os teus exames estão normais. O teu corpo não.",
    intro:
      "Preview homepage v2 · acompanhamento clínico em saúde hormonal feminina.",
    noindex: true,
  },
  // Lead magnet · landing de captura
  {
    path: "/guia-saciedade",
    title: "Guia Gratuito · Porque tem fome pouco depois de comer? · Catarina Veiga",
    description:
      "A fisiologia da saciedade, os erros comuns que aumentam a fome e 29 receitas ricas em proteína. Para mais saciedade, menos cravings e energia estável.",
    h1: "Porque tem fome pouco depois de comer?",
    intro:
      "Os exames podem estar normais. O seu corpo não. Receba gratuitamente o guia com explicação simples da fisiologia da saciedade, os erros mais comuns que aumentam a fome, estratégias práticas para energia e controlo alimentar, e 29 receitas ricas em proteína.",
  },
  // English consultations · landing para anglófonas em Portugal
  {
    path: "/english-consultations",
    title: "Women's Health & Perimenopause Support in Portugal | Catarina Veiga",
    description:
      "English-speaking consultations for women with fatigue, poor sleep, anxiety and perimenopause symptoms. Online and in Cascais, Portugal.",
    h1: "You've been told everything looks normal. So why don't you feel normal?",
    intro:
      "English-speaking consultations for women with persistent symptoms despite normal blood tests. Fatigue, poor sleep, anxiety, brain fog, perimenopause. Online worldwide or in-person in Parede, Cascais.",
    lang: "en",
  },
  // Páginas legais (obrigatório RGPD: têm de responder 200)
  {
    path: "/aviso-legal",
    title: "Aviso Legal · Catarina Veiga",
    description:
      "Aviso legal do website catarinaveiga.com: identificação, âmbito dos serviços e limitações de responsabilidade.",
    h1: "Aviso Legal",
    intro:
      "Identificação do responsável pelo website, âmbito dos serviços de Medicina Tradicional Chinesa e limitações de responsabilidade.",
    // noindex (18/11): continua a responder 200 e acessivel pelo rodape, mas
    // fora do Google e das respostas de IA, que citavam os avisos desta pagina.
    noindex: true,
  },
  {
    path: "/politica-privacidade",
    title: "Política de Privacidade · Catarina Veiga",
    description:
      "Política de privacidade e protecção de dados pessoais do website catarinaveiga.com, em conformidade com o RGPD.",
    h1: "Política de Privacidade",
    intro:
      "Como são recolhidos, tratados e protegidos os teus dados pessoais neste website, em conformidade com o Regulamento Geral de Protecção de Dados.",
    noindex: true,
  },
  {
    path: "/guia-sono",
    title: "Guia Gratuito: Achas Que Tens Insónia. Não Tens. | Catarina Veiga",
    description:
      "Reset circadiano para mulheres em perimenopausa: os 3 erros que confundem higiene de sono com insónia, autoavaliação e protocolo de 4 semanas. Gratuito.",
    h1: "Achas que tens insónia. Não tens.",
    intro:
      "Um protocolo clínico de reset circadiano para mulheres em perimenopausa. Os três erros que confundem higiene de sono com insónia, e o que fazer em vez disso. 18 páginas, sintetizadas a partir de mais de 200 consultas reais. Gratuito, em troca do email.",
  },
  {
    path: "/termos-utilizacao",
    title: "Termos de Utilização · Catarina Veiga",
    description:
      "Termos e condições de utilização do website catarinaveiga.com e dos serviços associados.",
    h1: "Termos de Utilização",
    intro:
      "Condições de utilização do website e dos serviços de telemedicina associados.",
    noindex: true,
  },
];

// ── Navegacao no HTML estatico ───────────────────────────────────
// As mesmas ligacoes do rodape (src/data/navegacao-rodape.json, lido tambem
// pelo FooterV2.tsx). Sem isto o HTML estatico nao tinha ligacoes internas:
// um rastreador que nao execute JavaScript so chegava as paginas pelo sitemap.
const NAV_RODAPE = JSON.parse(
  readFileSync(new URL("../src/data/navegacao-rodape.json", import.meta.url), "utf-8")
).itens;
// "Ler tambem": o mesmo ficheiro que o src/components/seo/LinksRelacionados.tsx.
const LINKS_RELACIONADOS = JSON.parse(
  readFileSync(new URL("../src/data/links-relacionados.json", import.meta.url), "utf-8")
).porPagina;
const lerTambemHtml = (path) => {
  const ligacoes = LINKS_RELACIONADOS[path];
  if (!ligacoes || !ligacoes.length) return "";
  return `<nav aria-label="Ler também" style="margin-top:32px"><p><strong>Ler também</strong></p><ul>${ligacoes
    .map((l) => `<li><a href="${l.href}" style="color:#4A5957">${escapeHtml(l.label)}</a></li>`)
    .join("")}</ul></nav>`;
};
const navEstaticaHtml = (path) =>
  `<nav aria-label="Navegação" style="margin-top:32px;line-height:1.9;font-size:0.95rem">${NAV_RODAPE.filter(
    (n) => n.href !== path
  )
    .map((n) => `<a href="${n.href}" style="color:#4A5957">${escapeHtml(n.label)}</a>`)
    .join(" · ")}</nav>`;

// ── Helper: generate the HTML for one route ──────────────────────
const OG_IMAGE_DEFAULT = "https://www.catarinaveiga.com/og-default.jpg";

// ── Corpo completo das paginas React ─────────────────────────────
// As paginas sao client-side: sem JavaScript (crawlers de IA como GPTBot,
// ClaudeBot ou PerplexityBot) so se via titulo, intro e FAQ. Cada ficheiro
// scripts/prerender-bodies/<rota>.html e o corpo da pagina em HTML semantico
// (h2/h3/p/ul/table), SEM h1 e SEM FAQ (esses entram por generatePage).
// Quando existe, substitui o extraHtml da rota se tiver mais texto.
// Atualizar: editar o ficheiro quando o texto da pagina React mudar.
const BODIES_DIR = join(__dirname, "prerender-bodies");
const countWords = (html) =>
  String(html || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

function loadBody(path, intro) {
  const slug = path.replace(/^\//, "");
  if (!slug) return null;
  const file = join(BODIES_DIR, `${slug}.html`);
  if (!existsSync(file)) return null;
  let html = readFileSync(file, "utf-8").trim();
  // A intro ja entra em generatePage: tirar a copia do snapshot
  if (intro) html = html.replace(`<p>${escapeHtml(intro)}</p>`, "");
  return html;
}

function generatePage({ path, title, description, h1, intro, ogImage, bodyHtml, noindex, article, faq, extraHtml, jsonLd, lang }) {
  const snapshot = loadBody(path, intro);
  if (snapshot && countWords(snapshot) > countWords(extraHtml)) extraHtml = snapshot;

  // Escapar aspas: title/description entram em atributos HTML
  title = String(title).replace(/"/g, "&quot;");
  description = String(description).replace(/"/g, "&quot;");
  const canonical = `https://www.catarinaveiga.com${path === "/" ? "" : path}`;
  const image = ogImage || OG_IMAGE_DEFAULT;

  // Build static content for crawlers
  let staticContent;
  if (bodyHtml) {
    // Full article content for blog posts
    staticContent = `<article style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif"><h1 style="font-size:2rem;line-height:1.2;margin-bottom:16px">${escapeHtml(h1)}</h1>${bodyHtml}${navEstaticaHtml(path)}</article>`;
  } else {
    // Minimal content for static pages. O FAQ entra tambem em HTML: o JSON-LD
    // sozinho nao da texto citavel aos crawlers de IA, e o Google espera que o
    // FAQPage corresponda a conteudo presente na pagina.
    const faqHtml =
      faq && faq.length
        ? `<section style="margin-top:48px"><h2 style="font-size:1.4rem;line-height:1.3;margin-bottom:8px">Perguntas frequentes</h2>${faq
            .map(
              (f) =>
                `<h3 style="font-size:1.05rem;line-height:1.4;margin:24px 0 6px">${escapeHtml(f.q)}</h3><p style="color:#666;line-height:1.6;margin:0">${escapeHtml(f.a)}</p>`
            )
            .join("")}</section>`
        : "";
    staticContent = `<div style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif"><h1 style="font-size:2rem;line-height:1.2;margin-bottom:16px">${escapeHtml(h1)}</h1><p style="color:#666;font-size:1.1rem;line-height:1.6">${escapeHtml(intro)}</p>${extraHtml || ""}${faqHtml}${lerTambemHtml(path)}${navEstaticaHtml(path)}</div>`;
  }

  let html = TEMPLATE;

  // Lingua da pagina (so a /english-consultations nao e em portugues)
  if (lang) html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);

  // Replace title
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);

  // Replace meta description
  html = html.replace(
    /<meta name="description" content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${description}">`
  );

  // Replace OG tags
  html = html.replace(
    /<meta property="og:title" content="[^"]*"[^>]*>/,
    `<meta property="og:title" content="${title}">`
  );
  html = html.replace(
    /<meta property="og:description" content="[^"]*"[^>]*>/,
    `<meta property="og:description" content="${description}">`
  );
  html = html.replace(
    /<meta property="og:url" content="[^"]*"[^>]*>/,
    `<meta property="og:url" content="${canonical}">`
  );
  html = html.replace(
    /<meta property="og:image" content="[^"]*"[^>]*>/,
    `<meta property="og:image" content="${image}">`
  );

  // Replace Twitter tags
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${title}">`
  );
  html = html.replace(
    /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${description}">`
  );
  html = html.replace(
    /<meta name="twitter:image" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image" content="${image}">`
  );

  // Replace canonical
  html = html.replace(
    /<link rel="canonical" href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${canonical}">`
  );

  // hreflang: so no par PT/EN real (homepage <-> english-consultations).
  // As restantes paginas nao tem equivalente noutra lingua, e hreflang
  // parcial errado e pior que nenhum (auditoria 2026-08-24).
  if (path === "/" || path === "/english-consultations") {
    const hreflang =
      `<link rel="alternate" hreflang="pt-PT" href="https://www.catarinaveiga.com/">` +
      `<link rel="alternate" hreflang="en" href="https://www.catarinaveiga.com/english-consultations">` +
      `<link rel="alternate" hreflang="x-default" href="https://www.catarinaveiga.com/">`;
    html = html.replace(`<link rel="canonical" href="${canonical}">`,
      `<link rel="canonical" href="${canonical}">` + hreflang);
  }

  // Noindex pages (previews, drafts): substituir a meta robots do template
  if (noindex) {
    html = html.replace(
      /<meta name="robots" content="[^"]*"\s*\/?>/,
      `<meta name="robots" content="noindex, nofollow">`
    );
  }

  // Article JSON-LD para posts do blog (E-E-A-T: autora ligada à entidade #person)
  if (article) {
    const articleLd = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.headline,
      description: article.description,
      datePublished: article.datePublished,
      dateModified: article.dateModified || article.datePublished,
      image: image,
      inLanguage: "pt-PT",
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      author: { "@id": "https://www.catarinaveiga.com/#person" },
      publisher: { "@type": "Organization", "@id": "https://www.catarinaveiga.com/#organization", name: "Catarina Veiga · Medicina Funcional Integrativa", url: "https://www.catarinaveiga.com", logo: { "@type": "ImageObject", url: "https://www.catarinaveiga.com/favicon.png", width: 192, height: 192 } },
    };
    const ldJson = JSON.stringify(articleLd).replace(/</g, "\\u003c");
    html = html.replace(
      "</head>",
      `  <script type="application/ld+json">${ldJson}</script>\n  </head>`
    );
  }

  // JSON-LD arbitrario por rota (crawler-visible; o structuredData do
  // SEOPageLayout e client-only e nunca chega ao crawler)
  if (jsonLd) {
    const extraJson = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
    html = html.replace(
      "</head>",
      `  <script type="application/ld+json">${extraJson}</script>\n  </head>`
    );
  }

  // FAQPage JSON-LD por rota (crawler-visible; o FAQSection do componente e client-only)
  if (faq && faq.length) {
    const faqLd = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    };
    const faqJson = JSON.stringify(faqLd).replace(/</g, "\\u003c");
    html = html.replace(
      "</head>",
      `  <script type="application/ld+json">${faqJson}</script>\n  </head>`
    );
  }

  // A fotografia da home so e precisa na home: nas outras paginas o preload
  // gastava a rede do telemovel numa imagem que nao aparece.
  if (path !== "/") {
    html = html.replace(/\s*<!-- Fotografia da home:[\s\S]*?data-preload-home[\s\S]*?\/>/, "");
  }

  // Consulta inicial chega ja montada (04/12/2026): o HTML da pagina real,
  // desenhado no build a partir do proprio codigo, com o CSS dela. O telemovel
  // mostra-a logo; o React depois substitui-a pela mesma pagina.
  let rootHtml = staticContent;
  if (path === "/consulta-inicial" && CONSULTA_SSR) {
    rootHtml = CONSULTA_SSR.html;
    const css = readdirSync(join(DIST, "assets")).find((f) => /^ConsultaInicial-[\w-]+\.css$/.test(f));
    const fonte = (CONSULTA_SSR.head.match(/href="([^"]+)"/) || [])[1];
    const heroi = (rootHtml.match(/<img[^>]*srcSet="([^"]+)"[^>]*src="([^"]+)"|<img[^>]*src="([^"]+)"[^>]*srcSet="([^"]+)"/) || []);
    const src = heroi[2] || heroi[3];
    const srcset = heroi[1] || heroi[4];
    let extra = "";
    if (src) extra += `  <link rel="preload" as="image" href="${src}"${srcset ? ` imagesrcset="${srcset}" imagesizes="(max-width: 767px) calc(100vw - 48px), 560px"` : ""} fetchpriority="high" />\n`;
    if (css) extra += `  <link rel="stylesheet" crossorigin href="/assets/${css}" />\n`;
    if (fonte) extra += `  <link rel="stylesheet" href="${fonte}" media="print" onload="this.media='all'" />\n`;
    html = html.replace("</head>", `${extra}  </head>`);
  }

  // Inject static content into #root
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root">${rootHtml}</div>`
  );

  return html;
}

// ── Datas de alteracao feitas no CODIGO ──────────────────────────
// O Sanity so conhece edicoes feitas no Sanity. O que se muda aqui (titulos
// SEO, extraHtml, paginas React) nao lhe chega, por isso o sitemap dizia ao
// Google que o artigo das 4h nao mudava desde 11 jun, e o Google nunca voltou
// a le-lo: 41 dias depois (6 out) ainda guardava o titulo antigo, confirmado
// com intitle:. Estas datas sao as REAIS, tiradas dos commits. O Google ignora
// o lastmod de sites que o inflacionam, por isso so se acrescenta aqui o que
// mudou de facto, e com a data em que mudou.
const LASTMOD_BLOG_CODIGO = {
  "acordar-as-4-da-manha-perimenopausa": "2026-12-04", // titulo e descricao novos (antes: 26 ago, titulo curto, f421e11)
  "glicemia-normal-resistencia-insulina": "2026-10-14", // titulo e descricao
  "nervo-vago-como-ativar-mulher": "2026-10-14",
  "colesterol-alto-mulher-causas-hormonais": "2026-10-14",
  "progesterona-baixa-sintomas-fase-lutea": "2026-10-14",
  "biomarcadores-analises-normais-mulher": "2026-10-14",
  // 14/10: correcoes no Sanity (scripts/corrigir-blog-2026-10.py), 11 artigos
  "ferritina-baixa": "2026-10-14",
  "jejum-intermitente-perimenopausa": "2026-10-14",
  "intestino-preso-nao-e-um-problema-de-fibra-e-um-problema-hormonal": "2026-10-14",
  "acompanhamento-de-saude-funcional": "2026-10-14",
  "laxante-natural-imediato": "2026-10-14",
  "analises-normais-sintomas-persistentes": "2026-10-14",
};
const LASTMOD_ROTAS = {
  "/consulta-inicial": "2026-10-03",
  // 18/11: o HTML estatico passou a incluir o corpo completo (prerender-bodies).
  // Mudou o que os rastreadores veem, nao o texto da pagina.
  "/metodo": "2026-11-18",
  // 11/12: descriptions encurtadas, h1 proprio em /exames-normais-mas-sintomas e
  // /avaliacao, texto estatico da /avaliacao e bloco "Ler tambem" (links-relacionados.json).
  "/exames-normais-mas-sintomas": "2026-12-11",
  "/avaliacao": "2026-12-11",
  "/tsh-normal-mas-com-sintomas": "2026-12-11",
  "/fadiga-exames-normais": "2026-12-11",
  "/segunda-opiniao-analises-normais": "2026-12-11",
  "/sobre": "2026-12-11",
  "/recursos": "2026-12-11",
  "/guia-saciedade": "2026-12-11",
  "/guia-sono": "2026-12-11",
  "/english-consultations": "2026-12-11",
  // 27/12: seccoes "trata-se?" e "de onde vem a falta de ferro", e referencia ao Rushton corrigida.
  "/ferritina-baixa-sintomas": "2026-12-27",
  "/insulina-jejum-o-que-significa": "2026-12-11",
  "/medicina-funcional": "2026-12-11",
  "/perimenopausa-sintomas": "2026-12-11",
  "/pequenos-almocos-ricos-em-proteina": "2026-12-11",
  "/vitamina-d-valores-funcionais": "2026-12-11",
};
const dataMaisRecente = (...ds) => ds.filter(Boolean).map((d) => String(d).split("T")[0]).sort().pop();

// ── Generate sitemap.xml ─────────────────────────────────────────
function generateSitemap(staticPages, blogPosts) {
  const today = new Date().toISOString().split("T")[0];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  // Static pages
  for (const page of staticPages) {
    if (page.noindex) continue;
    const loc = `https://www.catarinaveiga.com${page.path === "/" ? "" : page.path}`;
    const priority = page.path === "/" ? "1.0" : page.path === "/blog" ? "0.7" : "0.8";
    const freq = page.path === "/" || page.path === "/blog" ? "weekly" : "monthly";
    const lm = LASTMOD_ROTAS[page.path] ? `\n    <lastmod>${LASTMOD_ROTAS[page.path]}</lastmod>` : "";
    xml += `  <url>\n    <loc>${loc}</loc>${lm}\n    <changefreq>${freq}</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`;
  }

  // Blog posts
  for (const post of blogPosts) {
    const slug = post.slug?.current;
    if (!slug) continue;
    const loc = `https://www.catarinaveiga.com/blog/${slug}`;
    const lastmod = dataMaisRecente(post.publishedAt, post._updatedAt, LASTMOD_BLOG_CODIGO[slug]) || today;
    xml += `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n`;
  }

  xml += `</urlset>\n`;
  return xml;
}

// ── Main ──────────────────────────────────────────────────────────
async function main() {
  let count = 0;

  // 0. Artigos do Sanity primeiro: a pagina /blog precisa da lista para a
  //    por no HTML estatico (antes so tinha titulo e uma frase, sem nenhuma
  //    ligacao para os artigos).
  console.log("⏳ Fetching blog posts from Sanity...");
  const posts = await fetchSanityPosts();
  console.log(`  Found ${posts.length} published posts`);
  const comSlug = posts.filter((p) => p.slug?.current);
  if (comSlug.length) {
    const blogPage = pages.find((p) => p.path === "/blog");
    blogPage.extraHtml = `<ul style="line-height:1.6;padding-left:20px;margin-top:24px">${comSlug
      .map((p) => {
        const slug = p.slug.current;
        const resumo = BLOG_SEO.descricoes[slug] || p.excerpt || "";
        return `<li style="margin-bottom:14px"><a href="/blog/${slug}" style="color:#4A5957">${escapeHtml(p.title)}</a>${
          resumo ? `<br><span style="color:#666">${escapeHtml(resumo)}</span>` : ""
        }</li>`;
      })
      .join("")}</ul>`;
  }

  // 1. Pre-render static pages
  for (const page of pages) {
    const html = generatePage(page);

    if (page.path === "/") {
      writeFileSync(join(DIST, "index.html"), html, "utf-8");
    } else {
      const dir = join(DIST, page.path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "index.html"), html, "utf-8");
    }
    count++;
  }

  console.log(`✓ Pre-rendered ${count} static pages`);

  // 1b. Generate 404.html (noindex) so orphan/unknown URLs return a real
  //     "not found" page instead of the homepage. Vercel serves dist/404.html
  //     with HTTP 404 for any path without a matching file, once the SPA
  //     catch-all rewrite is removed. Keeps the SPA bundle so humans with JS
  //     still get client-side routing for valid deep links.
  const notFoundHtml = generatePage({
    path: "/404",
    title: "Página não encontrada | Catarina Veiga",
    description:
      "A página que procura não existe ou foi movida. Explore o site de Catarina Veiga: saúde hormonal feminina, perimenopausa e medicina funcional integrativa.",
    h1: "Página não encontrada",
    intro:
      "A página que procura não existe ou foi movida. Pode voltar à página inicial ou explorar os artigos sobre saúde hormonal feminina, perimenopausa e medicina funcional integrativa.",
    noindex: true,
  });
  writeFileSync(join(DIST, "404.html"), notFoundHtml, "utf-8");
  console.log("✓ Generated 404.html (noindex)");

  // 2. Pre-render blog posts from Sanity (ja carregados no passo 0)

  // Titulos <title> curtos para artigos cujo titulo editorial e longo demais.
  // O Google corta o <title> por volta dos 60 caracteres; o h1 fica intacto,
  // porque para quem le a pagina o titulo longo funciona melhor.
  //
  // acordar-as-4-da-manha-perimenopausa: o titulo tinha 107 caracteres e
  // aparecia truncado em "Porque acordo sempre as 4h da manha? O que vejo ...".
  // A palavra que a distingue de todos os concorrentes, perimenopausa, era
  // precisamente a que desaparecia. Linha de base a 26 ago 2026, 28 dias:
  // 1280 impressoes, 21 cliques, CTR 1,6%, posicao media 7,8. Medir a 30 dias.
  //
  // 4 dez 2026: com o titulo "Acordar as 4 da manha na perimenopausa: porque",
  // 28 dias deram 1022 impressoes, 4 cliques, CTR 0,39%, posicao media 8,0. A
  // posicao manteve-se e o CTR caiu. As consultas visiveis ("acordar sempre as
  // 4 da manha", "significado de acordar as 4 da manha") nao falam em
  // perimenopausa, por isso o titulo passa a comecar pela consulta e a
  // perimenopausa fica na descricao. Nao prova que a causa foi o titulo: os
  // resultados do Google tambem podem ter mudado. Medir a 14 e a 28 dias.
  const SEO_TITLE_CURTO = BLOG_SEO.titulos;

  // Meta description por slug quando o post nao tem excerto no Sanity. Cada
  // frase resume o que ja esta no corpo do artigo; nada novo.
  const BLOG_DESC = BLOG_SEO.descricoes;

  // FAQPage JSON-LD por slug. As respostas replicam frases visiveis no corpo
  // do artigo (obrigatorio: o LD tem de refletir conteudo visivel na pagina).
  const BLOG_FAQ = {
    // Replica VERBATIM as FAQ do corpo (scripts/publicar-post-barriga-inchada.py).
    "barriga-inchada-fim-do-dia": [
      {
        q: "A barriga inchada é sempre sinal de intolerância alimentar?",
        a: "Não. Muitas vezes a pessoa reage a vários alimentos porque o intestino está lento ou a flora está desequilibrada, e não por ter uma intolerância a cada um deles. Por isso tirar alimentos um a um costuma dar resultados curtos.",
      },
      {
        q: "Devo fazer a dieta FODMAP sozinha?",
        a: "A dieta baixa em FODMAP é das abordagens com melhores resultados no inchaço associado ao cólon irritável [7]. Mas é restritiva e não foi pensada para durar meses: tem três fases (retirar, reintroduzir e personalizar), e as recomendações médicas sugerem fazê-la com acompanhamento profissional [3]. Sem a reintrodução, acabas a comer cada vez menos variedade, o que também prejudica a flora intestinal.",
      },
      {
        q: "Porque é que incho mais antes do período?",
        a: "Os sintomas digestivos tendem a piorar quando o estrogénio e a progesterona descem, nos dias antes e durante a menstruação [5]. Se o inchaço segue sempre o ciclo, isso é uma pista importante para a consulta.",
      },
      {
        q: "Preciso de fazer um teste ao microbioma ou ao SIBO?",
        a: "Nem sempre. Sem sinais de alarme, muitas vezes a história clínica e as análises que já tens chegam para definir os primeiros passos [2]. Quando o padrão o justifica, posso prescrever o teste respiratório ao SIBO (hidrogénio e metano), o GI360 ou os ácidos orgânicos.",
      },
      {
        q: "Os probióticos ajudam no inchaço?",
        a: "Os resultados dos estudos são contraditórios: a associação americana de gastrenterologia não os recomenda para o inchaço, e o consenso europeu admite-os em alguns casos [2][3]. Tomar um probiótico ao acaso raramente resolve. Primeiro é preciso perceber o mecanismo.",
      },
      {
        q: "A consulta é presencial?",
        a: "Por agora é só online, para Portugal e para o estrangeiro, em português ou inglês.",
      },
    ],
    "conversao-t4-t3-tsh-normal-cansada": [
      {
        q: "Posso ter sintomas de tiroide com o TSH normal?",
        a: "Sim. O TSH mede o sinal de comando entre o cérebro e a tiroide, não a quantidade de T3 ativa que chega às células. Podes ter TSH e T4 normais e ainda assim pouca T3, porque a conversão de T4 em T3 acontece sobretudo fora da tiroide e pode estar comprometida.",
      },
      {
        q: "Que análises mostram a conversão de T4 em T3?",
        a: "TSH, T4 livre e T3 livre pedidos no mesmo dia, com a ferritina ao lado. Um T3 livre encostado ao fundo do intervalo com um T4 livre confortável é o padrão que, na leitura funcional, aponta para conversão reduzida.",
      },
      {
        q: "O que trava a conversão de T4 em T3?",
        a: "Défice de selénio, zinco ou ferro, stress fisiológico prolongado e restrição calórica agressiva. Na perimenopausa, estas três forças aparecem frequentemente ao mesmo tempo.",
      },
      {
        q: "Devo tomar selénio para melhorar a conversão?",
        a: "Não sem medir primeiro. O selénio tem uma janela estreita entre a dose útil e o excesso, e se o travão for o ferro, o cortisol ou a restrição calórica, o selénio não resolve nada.",
      },
    ],
    // As entradas seguintes replicam VERBATIM as FAQ ja visiveis no corpo
    // dos artigos no Sanity (nao inventar nem editar aqui sem editar la).
    "ferritina-baixa": [
      {
        q: "A minha ferritina está em 25 ng/mL e o laboratório diz que é normal. E agora?",
        a: "25 ng/mL está dentro do intervalo de referência mas abaixo do funcional (70 a 120 ng/mL). Se tens fadiga, queda de cabelo, brain fog ou intolerância ao frio, a ferritina merece atenção clínica. O contexto tem mais peso do que o número isolado.",
      },
      {
        q: "Qual é o valor para parar a queda de cabelo?",
        a: "A literatura aponta para melhoria acima dos 40-50 ng/mL, com estabilização mais consistente acima dos 70. Mas o ciclo do folículo demora 3 a 6 meses. Melhoria visível raramente aparece antes dos 4 a 6 meses de suplementação.",
      },
      {
        q: "Posso ter ferritina baixa mesmo comendo carne?",
        a: "Sim. A absorção comprometida (hipocloridria, inflamação, disbiose) pode resultar em défice mesmo com ingestão adequada. E perdas menstruais aumentadas superam o que a dieta repõe.",
      },
      {
        q: "A ferritina pode estar normal mas o ferro em falta?",
        a: "Sim. A ferritina sobe com a inflamação, independentemente das reservas. Ferritina de 40-80 ng/mL com CRP elevada pode mascarar um défice real. Saturação de transferrina e receptor solúvel de transferrina são mais fiáveis nestes casos.",
      },
      {
        q: "O cansaço por ferritina baixa acontece sem anemia?",
        a: "Acontece. Verdon et al. (2003, BMJ) e Vaucher et al. (2012, CMAJ) demonstraram-no em ensaios randomizados. Mulheres não-anémicas com ferritina abaixo de 50 ng/mL melhoraram com ferro.",
      },
      {
        q: "Quanto tempo demora a subir?",
        a: "Parcialmente, 3 a 4 meses. Se a absorção está comprometida ou há perdas contínuas, 6 meses ou mais. Controlo ao fim de 3 a 4 meses.",
      },
    ],
    "jejum-intermitente-perimenopausa": [
      {
        q: "Posso fazer 16:8 na perimenopausa?",
        a: "Algumas mulheres podem, especialmente as que dormem bem, têm stress controlado e sintomas ligeiros. Mas para a maioria, 16:8 é demasiado agressivo como ponto de partida. A recomendação clínica: começar com 12:12, avaliar a resposta durante 4-6 semanas, e alargar apenas se os sintomas melhorarem. Nunca saltar o pequeno-almoço como primeira estratégia.",
      },
      {
        q: "O jejum piora os afrontamentos?",
        a: "Há um mecanismo biológico plausível (o cortisol baixa o limiar termorregulador) e observação clínica consistente de que os afrontamentos aumentam em frequência e intensidade com o jejum em algumas mulheres. Se notou que os afrontamentos pioraram desde que começou o jejum, esse é um sinal para modificar o protocolo.",
      },
      {
        q: "Jejum intermitente engorda na menopausa?",
        a: "Não universalmente, mas o ganho de peso paradoxal está documentado em mulheres na perimenopausa com protocolos agressivos. O mecanismo é a deposição de gordura visceral mediada pelo cortisol e o catabolismo muscular. Se está a ganhar peso apesar de comer menos, especialmente na zona abdominal, o protocolo está a produzir o oposto do efeito pretendido.",
      },
      {
        q: "Qual o melhor regime alimentar na perimenopausa?",
        a: "A evidência actual apoia: comer nos primeiros 60 minutos após acordar com 30-40g de proteína; três refeições com proteína adequada em cada uma; hidratos complexos permitidos ao jantar para apoiar o sono; janela alimentar de 10-12 horas alinhada com a luz do dia; densidade nutricional sobre restrição calórica.",
      },
    ],
    "nervo-vago-como-ativar-mulher": [
      {
        q: "Como activar o nervo vago de forma eficaz?",
        a: "As técnicas com mais evidência são respiração diafragmática lenta (expiração mais longa que a inspiração), humming ou canto, gargarejar com água, e exposição ao frio. Mas se houver uma causa fisiológica subjacente (hormonal, tiroideia ou inflamatória) estas técnicas têm efeito limitado sem investigar o terreno.",
      },
      {
        q: "O que causa baixo tónus vagal?",
        a: "Stress crónico, cortisol desregulado, inflamação sistémica de baixo grau, disfunção tiroideia subclínica, défice de ferritina e desequilíbrios hormonais são as causas mais frequentes em mulheres. É raro ter baixo tónus vagal por uma causa isolada.",
      },
      {
        q: "O nervo vago afecta a digestão?",
        a: "Sim, directamente. O nervo vago inerva o estômago e o intestino e regula a motilidade, a produção de ácido gástrico e a comunicação do eixo intestino-cérebro. Baixo tónus vagal contribui para digestão lenta, obstipação e intestino irritável.",
      },
      {
        q: "Existe relação entre nervo vago e perimenopausa?",
        a: "Sim. A queda de estrogénio na perimenopausa afecta directamente a regulação do sistema nervoso autónomo e reduz o tónus vagal. Muitas mulheres descrevem o início da perimenopausa como não se reconhecerem; parte desse padrão tem base fisiológica no nervo vago.",
      },
      {
        q: "O nervo vago pode ser treinado?",
        a: "O tónus vagal é mensurável, através da variabilidade da frequência cardíaca, e pode melhorar com intervenções consistentes. Mas o treino é mais eficaz quando as causas fisiológicas subjacentes são identificadas e abordadas em simultâneo.",
      },
    ],
    "glicemia-normal-resistencia-insulina": [
      {
        q: "A insulina em jejum faz parte das análises de rotina?",
        a: "Não. Na maioria dos pedidos de rotina consta a glicose em jejum e, por vezes, a HbA1c. A insulina tem de ser pedida especificamente.",
      },
      {
        q: "Se a glicémia estiver normal, ainda assim vale a pena medir a insulina?",
        a: "É exactamente aí que faz mais sentido. A glicémia normal é o que se espera encontrar durante todo o período em que a compensação ainda funciona, que é o período em que há mais margem para intervir.",
      },
      {
        q: "Que valores de insulina em jejum se consideram elevados?",
        a: "O intervalo de referência laboratorial é largo e varia entre laboratórios, porque os doseamentos não estão padronizados. Em medicina funcional usa-se uma janela óptima entre 2 e 5 µU/mL. Valores acima dessa janela, com glicémia normal, sugerem compensação em curso e devem ser interpretados com o restante painel.",
      },
      {
        q: "O HOMA-IR substitui a insulina em jejum?",
        a: "Não substitui, deriva dela. O HOMA-IR calcula-se a partir da glicose e da insulina em jejum, pelo que é preciso doseá-las na mesma colheita.",
      },
      {
        q: "A resistência à insulina causa sintomas antes de haver diabetes?",
        a: "É frequente haver queda de energia a meio da manhã ou depois das refeições, vontade de doce ao fim da tarde e dificuldade de concentração. Nenhum destes sintomas é específico, e nenhum substitui a análise.",
      },
      {
        q: "Isto aplica-se a quem não tem excesso de peso?",
        a: "Sim. O conceito de limiar individual de gordura tolerada explica precisamente os casos de disfunção metabólica sem excesso de peso aparente.",
      },
    ],
  };

  let blogCount = 0;
  for (const post of posts) {
    const slug = post.slug?.current;
    if (!slug) {
      console.warn(`  ⚠ Post "${post.title}" has no slug — skipping`);
      continue;
    }

    let bodyHtml = portableTextToHtml(post.body);
    // Ler a seguir (mesmo mapa que o BlogArticle.tsx), visivel sem JS.
    {
      const ligacoes = [...(LER_A_SEGUIR.porArtigo[slug] || LER_A_SEGUIR.padrao), LER_A_SEGUIR.consulta];
      bodyHtml += `<nav aria-label="Ler a seguir" style="margin-top:32px"><p><strong>Ler a seguir</strong></p><ul>${ligacoes
        .map((l) => `<li><a href="${l.href}" style="color:#4A5957">${escapeHtml(l.label)}</a></li>`)
        .join("")}</ul></nav>`;
    }
    // Guia do sono no fim do artigo das 4h, tambem no HTML estatico:
    // a mesma ligacao que o React faz, visivel para crawlers sem JS.
    if (slug === "acordar-as-4-da-manha-perimenopausa") {
      bodyHtml += `<p style="margin-top:32px;padding:20px;border:1px solid #dfe5e2;border-radius:12px"><strong>Guia gratuito:</strong> tudo o que leste neste artigo, organizado num protocolo de reset circadiano de 4 semanas, com autoavaliação e tracker. <a href="/guia-sono" style="color:#4A5957">Achas que tens insónia. Não tens. · Receber o guia</a></p>`;
    }
    const description =
      BLOG_DESC[slug] ||
      post.excerpt ||
      portableTextToPlain(post.body, 155) ||
      "Artigo de medicina funcional integrativa por Catarina Veiga.";
    const ogImage = post.mainImage?.asset?.url || OG_IMAGE_DEFAULT;

    const pageData = {
      path: `/blog/${slug}`,
      title: `${SEO_TITLE_CURTO[slug] || post.title} | Catarina Veiga`,
      description,
      h1: post.title,
      intro: post.excerpt || "",
      ogImage,
      bodyHtml,
      article: {
        headline: post.title,
        description,
        datePublished: post.publishedAt || undefined,
      },
      faq: BLOG_FAQ[slug],
    };

    const html = generatePage(pageData);
    const dir = join(DIST, "blog", slug);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html, "utf-8");

    blogCount++;
    console.log(`  ✓ /blog/${slug}`);
  }

  console.log(`✓ Pre-rendered ${blogCount} blog posts from Sanity`);

  // 3. Generate dynamic sitemap
  const sitemap = generateSitemap(pages, posts);
  writeFileSync(join(DIST, "sitemap.xml"), sitemap, "utf-8");
  console.log(`✓ Generated sitemap.xml with ${count + blogCount} URLs`);

  // 4. Update robots.txt to point to www
  const robotsTxt = `User-agent: *\nAllow: /\n\nSitemap: https://www.catarinaveiga.com/sitemap.xml\n`;
  writeFileSync(join(DIST, "robots.txt"), robotsTxt, "utf-8");
  console.log(`✓ Updated robots.txt`);

  console.log(`\n🏁 Total: ${count + blogCount} pages pre-rendered`);
}

main().catch((err) => {
  console.error("Pre-render failed:", err);
  process.exit(1);
});
