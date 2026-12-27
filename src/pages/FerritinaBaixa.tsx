import { useState } from "react";
import SEOPageLayout from "@/components/seo/SEOPageLayout";
import SEOHero from "@/components/seo/SEOHero";
import SEOComparison from "@/components/seo/SEOComparison";
import SEOSymptomGrid from "@/components/seo/SEOSymptomGrid";
import SEOImpactQuote from "@/components/seo/SEOImpactQuote";
import SEOContentSection from "@/components/seo/SEOContentSection";
import SEOPatternCards from "@/components/seo/SEOPatternCards";
import SEOCalculator from "@/components/seo/SEOCalculator";
import SEOCTA from "@/components/seo/SEOCTA";
import { Link } from "react-router-dom";
import { useFadeUp } from "@/hooks/useFadeUp";

const symptoms = [
  "Fadiga persistente, mesmo após descanso adequado",
  "Queda de cabelo difusa ou aumento de queda sazonal",
  "Intolerância ao frio, especialmente nas extremidades",
  "Dificuldade de concentração e nevoeiro mental",
  "Recuperação lenta após exercício físico",
  "Palpitações ou falta de ar com esforço moderado",
  "Unhas frágeis, quebradiças ou com estrias",
  "Sintomas de hipotiroidismo com TSH normal",
];

const patterns = [
  { title: "Ferritina + TSH elevado", desc: "Padrão frequente em disfunção tiroideia subclínica" },
  { title: "Ferritina baixa + VGM aumentado", desc: "Pode indicar coexistência de défice de B12 ou folato" },
  { title: "Ferritina baixa + PCR elevada", desc: "A inflamação pode falsear a ferritina para cima" },
  { title: "Ferritina baixa + vitamina D baixa", desc: "Padrão de deplecção múltipla em fadiga crónica" },
];

// Tabela por valor (14/10/2026, aprovada pela Catarina). As leituras de 15 a
// 120 repetem frases ja publicadas nesta pagina; o limiar de 15 e o de 70 com
// inflamacao sao da OMS (eLENA, guideline de 2020).
const ferritinaPorValor: [string, string, string][] = [
  ["abaixo de 15", "Défice de ferro", "Reservas esgotadas (é também o limiar da OMS para adultos saudáveis)"],
  ["15 a 30", "Normal", "Reservas insuficientes"],
  ["30 a 50", "Normal", "Défice funcional comum"],
  ["50 a 70", "Normal", "Muitas mulheres já têm sintomas"],
  ["70 a 120", "Normal", "Intervalo funcional"],
];

const causes = [
  { title: "Perdas menstruais", desc: "Ciclos abundantes aumentam as necessidades de ferro" },
  { title: "Absorção reduzida", desc: "Permeabilidade intestinal, hipocloridria ou dieta pobre em ferro biodisponível" },
  { title: "Stress crónico", desc: "Cortisol elevado interfere com absorção e utilização de ferro" },
  { title: "Inflamação crónica", desc: "A hepcidina sequestra o ferro nos depósitos" },
  { title: "Gravidez e pós-parto", desc: "Necessidades aumentadas e recuperação lenta" },
  { title: "Dietas restritivas", desc: "Vegetariana, vegana ou baixo consumo de proteína animal" },
];

const ferritinCalc = (values: string[]) => {
  const f = parseFloat(values[0]);
  if (isNaN(f) || f < 0) return null;
  const h = parseFloat(values[1]);

  let icon = "", text = "";
  if (f > 150) {
    icon = "◆"; text = "Ferritina elevada. Valores elevados podem associar-se a inflamação, sobrecarga de ferro ou outras condições que merecem avaliação.";
  } else if (f >= 70) {
    icon = "✓"; text = "Ferritina dentro do intervalo funcional (70 a 120 ng/mL). As reservas de ferro parecem adequadas.";
  } else if (f >= 50) {
    icon = "◐"; text = "Ferritina abaixo do intervalo funcional (50 a 69 ng/mL). O laboratório considera normal, mas pode não ser suficiente para energia, cabelo e cognição.";
  } else if (f >= 30) {
    icon = "◐"; text = "Ferritina limítrofe (30 a 49 ng/mL). Pode associar-se a fadiga, queda de cabelo ou dificuldade de concentração.";
  } else {
    icon = "◇"; text = "Ferritina baixa (abaixo de 30 ng/mL). Reservas de ferro insuficientes: merece investigação clínica.";
  }

  let note: string | undefined;
  if (!isNaN(h) && h >= 12 && f < 70) {
    note = "Hemoglobina normal com ferritina abaixo do intervalo funcional: padrão compatível com défice de ferro sem anemia. Vale a pena pedir também a saturação de transferrina.";
  }

  return { icon, text, note };
};

const FAQSection = () => {
  const ref = useFadeUp();
  const faqs = [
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
      q: "E se a ferritina não subir com suplementação?",
      a: "Se fizeres suplementação correctamente durante três meses ou mais e a ferritina não subir de forma significativa, raramente é falta de ferro na alimentação. Ou há uma perda contínua que ninguém contabilizou, e nas mulheres a causa mais frequente é ginecológica (miomas, pólipos, endometriose), ou há um problema de absorção. Este é um cenário que exige investigação médica.",
    },
    {
      q: "A ferritina baixa pode afectar a tiróide?",
      a: "A combinação de ferritina baixa com TSH elevado é um padrão frequente em disfunção tiroideia subclínica. Por isso, a ferritina raramente deve ser avaliada isoladamente: o padrão mais informativo inclui a combinação com outros biomarcadores, como TSH, VGM, PCR e vitamina D.",
    },
  ];

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <section ref={ref} className="bg-background py-28 md:py-36 px-6">
      <div className="max-w-3xl mx-auto fade-up">
        <p className="font-sans text-[11px] font-normal tracking-[0.25em] uppercase text-matcha mb-6">
          Perguntas frequentes
        </p>
        <h2 className="font-serif text-3xl md:text-[2.75rem] font-light text-foreground leading-tight mb-16">
          FAQ: ferritina baixa
        </h2>
        <div className="space-y-10">
          {faqs.map((faq, i) => (
            <div key={i}>
              <h3 className="font-sans font-normal text-foreground text-[17px] mb-3">
                {faq.q}
              </h3>
              <p className="font-sans font-normal text-foreground/85 text-[16px] leading-[1.85]">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

const FerritinaBaixa = () => {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "Ferritina Baixa com Hemoglobina Normal: Sintomas e Causas",
    "description": "Ferritina baixa com hemoglobina normal? Sintomas, causas e a diferença entre valores laboratoriais e funcionais: porque há défice de ferro sem anemia.",
    "url": "https://www.catarinaveiga.com/ferritina-baixa-sintomas",
    "inLanguage": "pt",
    "publisher": { "@type": "Organization", "name": "Catarina Veiga · Medicina Funcional Integrativa", "url": "https://www.catarinaveiga.com" },
  };

  return (
    <SEOPageLayout
      title="Ferritina baixa e hemoglobina normal: sintomas e causas | Catarina Veiga"
      description="Ferritina baixa com hemoglobina normal? Sintomas, causas e a diferença entre valores laboratoriais e funcionais: porque há défice de ferro sem anemia."
      canonical="https://www.catarinaveiga.com/ferritina-baixa-sintomas"
      structuredData={structuredData}
    >
      <SEOHero
        label="Medicina Funcional · Ferro"
        title="Ferritina baixa com hemoglobina normal: sintomas e causas"
        intro="Muitas mulheres têm ferritina dentro dos valores de referência e hemoglobina normal, e ainda assim apresentam fadiga persistente, queda de cabelo e dificuldade de recuperação. É défice de ferro sem anemia."
        breadcrumb={[
          { label: "Início", to: "/" },
          { label: "Recursos", to: "/recursos" },
          { label: "Ferritina" },
        ]}
      />

      <SEOContentSection label="O essencial" title="O que é a ferritina e porque importa">
        <p>
          A ferritina é a principal proteína de armazenamento de ferro no organismo. Ao contrário da hemoglobina, que mede o ferro em circulação, a ferritina mede as reservas disponíveis para uso celular.
        </p>
        <p>
          O ferro é necessário para produção de energia mitocondrial, síntese de neurotransmissores, função tiroideia e manutenção do folículo piloso. Quando as reservas são insuficientes, estes processos são os primeiros a ser comprometidos, mesmo antes de a hemoglobina descer.
        </p>
      </SEOContentSection>

      <SEOContentSection
        label="O mecanismo"
        title="Porque é que a hemoglobina continua normal"
      >
        <p>
          O corpo não trata todos os tecidos por igual. Quando as reservas de
          ferro começam a descer, entra num modo de racionamento: retira ferro
          dos músculos, da tiroide, do folículo piloso e do cérebro para
          proteger uma única função, a produção de glóbulos vermelhos.
        </p>
        <p>
          É por isso que o hemograma continua a dar normal enquanto tudo o
          resto começa a falhar. A anemia é o último degrau, não o primeiro. Se
          esperares por ela para agir, esperaste anos a mais.
        </p>
      </SEOContentSection>

      <SEOImpactQuote quote="É possível ter hemoglobina normal e ferritina baixa. Os exames convencionais não identificam anemia, mas o corpo já está a funcionar com reservas insuficientes." />

      <SEOSymptomGrid
        label="Reconheces isto?"
        title="Sintomas frequentes de ferritina baixa ou insuficiente"
        symptoms={symptoms}
      />

      <SEOComparison
        label="A diferença que importa"
        title="Valores laboratoriais vs valores funcionais"
        conventional={{
          range: "10 a 150 ng/mL",
          items: [
            "Qualquer valor acima de 10 é considerado normal",
            "Intervalo baseado na distribuição estatística da população",
            "Não distingue entre ausência de anemia e reservas óptimas",
          ],
        }}
        functional={{
          range: "70 a 120 ng/mL",
          items: [
            "70 é o valor que Rushton recomenda em mulheres com queda de cabelo",
            "Intervalo associado a energia, cabelo e cognição óptimos",
            "Considera as necessidades fisiológicas individuais",
          ],
        }}
        source="Rushton DH. Nutritional factors and hair loss. Clin Exp Dermatol. 2002;27(5):396-404. Soppi ET. Iron deficiency without anemia. Clin Case Rep. 2018. PMID: 29468045"
      />

      <SEOContentSection
        label="De onde vem o número"
        title="Porquê 70, e não 30"
      >
        <p>
          O 70 é o meu critério clínico, e tem uma referência por trás. Num artigo de 2002 no Clinical and Experimental Dermatology, Rushton recomenda 70 µg/L (o mesmo que ng/mL) em mulheres com queda de cabelo, e reconhece que o papel do ferro nessa queda ainda não estava definitivamente estabelecido.
        </p>
        <p>
          É por isso que uso 70 como piso e não 30, que é o número a partir do
          qual o laboratório deixa de sinalizar. Entre esses dois valores há
          uma faixa enorme de mulheres a quem foi dito que estava tudo bem.
        </p>
        <p>
          Sou transparente sobre o resto: outras escolas funcionais usam
          intervalos mais baixos. A Optimal DX publica 45 a 79 ng/mL, e há
          clínicas que trabalham com 50 a 100. O tecto de 120 que uso vem da
          minha prática clínica, não de um estudo. Onde há evidência, digo qual
          é. Onde é experiência, digo que é experiência.
        </p>
      </SEOContentSection>

      <SEOContentSection
        label="Por valor"
        title="A minha ferritina está em 12, 25 ou 50: o que significa?"
        bg="almond"
      >
        <p>
          O laboratório marca como normal quase tudo o que está acima de 10 ou 15 ng/mL. Esta é a forma como leio cada
          intervalo numa mulher.
        </p>
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full border-collapse text-[14px] md:text-[15px] leading-[1.45]">
            <thead>
              <tr className="border-b border-foreground/20 text-left">
                <th className="py-3 pr-4 font-medium">Ferritina (ng/mL)</th>
                <th className="py-3 pr-4 font-medium">O laboratório diz</th>
                <th className="py-3 font-medium">Como leio numa mulher</th>
              </tr>
            </thead>
            <tbody>
              {ferritinaPorValor.map(([valor, lab, leitura]) => (
                <tr key={valor} className="border-b border-foreground/10 align-top">
                  <td className="py-3 pr-3 md:pr-4 tabular-nums font-medium text-foreground">{valor}</td>
                  <td className="py-3 pr-4">{lab}</td>
                  <td className="py-3">{leitura}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Com inflamação, a OMS sobe o limiar do défice para 70, porque a ferritina sobe com a inflamação e mascara a falta
          de ferro.
        </p>
        <p className="text-[13px] text-foreground/60">
          Fonte dos limiares de 15 e de 70 com inflamação: Organização Mundial da Saúde, WHO guideline on use of ferritin
          concentrations to assess iron status in individuals and populations, 2020 (resumo eLENA).
        </p>
      </SEOContentSection>

      <SEOContentSection
        label="O que pedir"
        title="A ferritina sozinha não chega"
      >
        <p>
          A ferritina é uma proteína de fase aguda: sobe com inflamação,
          infecção ou excesso de peso. Isso significa que pode dar um valor
          tranquilizador enquanto as reservas estão de facto vazias. Para saber
          o que se passa a sério, há três valores que fazem a diferença.
        </p>
        <p>
          <strong>Saturação de transferrina.</strong> Mostra que percentagem do
          ferro está a ser efectivamente transportada. Abaixo de 20 por cento,
          os tecidos já estão em falta, mesmo com ferritina aparentemente
          aceitável. É o valor que mais falta nas análises que recebo.
        </p>
        <p>
          <strong>PCR ou proteína C reactiva.</strong> Se estiver elevada, a
          ferritina está inflada e não pode ser lida à letra. Uma ferritina de
          80 com PCR alta pode corresponder a reservas muito mais baixas.
        </p>
        <p>
          <strong>Hemograma completo, incluindo VGM.</strong> Um volume
          globular médio no limite inferior sugere que o défice já começou a
          afectar a produção. Um VGM aumentado ao mesmo tempo que a ferritina
          está baixa levanta outra hipótese: défice simultâneo de B12 ou
          folato, que mascara os dois.
        </p>
      </SEOContentSection>

      <SEOContentSection label="O que fazer" title="Ferritina baixa sem anemia: trata-se?">
        <p>
          Sim. Se a ferritina está baixa, trato de a subir, mesmo com a hemoglobina normal. Há ensaios em mulheres cansadas, sem anemia e com ferritina abaixo de 50, em que o ferro reduziu o cansaço mais do que o placebo. Não vejo razão para esperar pela anemia.
        </p>
        <p>
          Aponto para 70 ng/mL. É o meu critério clínico, e convém dizê-lo, porque as orientações internacionais não concordam num alvo único.
        </p>
        <p>
          Conta com meses. Num dos ensaios, com 80 mg de ferro por dia, a ferritina subiu em 12 semanas cerca de 11 µg/L a mais do que com placebo. Quem tolera mal o ferro pode tomá-lo em dias alternados: para a mesma quantidade total, a ferritina sobe o mesmo e há menos queixas digestivas, mas demora o dobro do tempo.
        </p>
        <p>
          Antes de tomares ferro, convém ter a ferritina e a saturação de transferrina avaliadas. Ferro a mais também faz mal.
        </p>
        <p className="text-[13px] text-foreground/60">
          Fontes: Verdon et al., BMJ, 2003; Vaucher et al., CMAJ, 2012; von Siebenthal et al., eClinicalMedicine, 2023.
        </p>
      </SEOContentSection>

      <SEOContentSection label="A causa" title="De onde vem a falta de ferro" bg="almond">
        <p>
          Se não se encontra a causa, a ferritina volta a descer.
        </p>
        <p>
          Antes da menopausa, começo pela menstruação, que é a explicação mais provável. Depois vejo o aparelho digestivo: doença celíaca, gastrite, <em>Helicobacter pylori</em>, cirurgia bariátrica, uso prolongado de protetores gástricos. Também se pode perder sangue pelo estômago ou pelo intestino sem dar por isso, por exemplo com anti-inflamatórios.
        </p>
        <p>
          Pergunto o que comes. Pouca carne ou peixe e dietas restritivas pesam, tal como o café ou o chá às refeições.
        </p>
        <p>
          E há o cobre, de que quase ninguém fala. As enzimas que passam o ferro do intestino e das reservas para o sangue precisam dele, e sem cobre suficiente o ferro pode estar lá e não ser usado. Avalio o cobre e a ceruloplasmina quando a resposta ao ferro fica aquém do esperado, depois de cirurgia bariátrica, em doenças que afetam a absorção, ou em quem toma zinco em dose alta há muito tempo. Avalia-se também a PCR, porque a inflamação faz subir os dois e pode esconder a falta. Não tomes cobre por rotina: em excesso é tóxico para o fígado, e na doença de Wilson está contraindicado.
        </p>
        <p>
          Sangue nas fezes, hemorragia depois da menopausa ou ferritina baixa depois da menopausa: vai ao médico sem demora.
        </p>
        <p className="text-[13px] text-foreground/60">
          Fontes: Snook et al., Gut, 2021; Vashchenko e MacGillivray, Nutrients, 2013; Myint et al., Annals of Hematology, 2018.
        </p>
      </SEOContentSection>

      <SEOContentSection
        label="Ferritina e tiroide"
        title="Porque é que a ferritina baixa imita o hipotiroidismo"
      >
        <p>
          Esta é a ligação que explica muitas consultas. A tiroide produz
          sobretudo T4, que é a forma de reserva. Para funcionar, o corpo tem
          de a converter em T3, a forma activa. Essa conversão precisa de
          ferro, e a própria peroxidase tiroideia, a enzima que fabrica as
          hormonas, é uma enzima que depende de ferro.
        </p>
        <p>
          Com ferritina baixa, essa conversão fica comprometida. O resultado é
          uma mulher com frio, cansaço, queda de cabelo, obstipação e
          pensamento lento, com um TSH perfeitamente normal. É-lhe dito que a
          tiroide está bem, e está: o problema é o ferro que ela precisa para
          trabalhar.
        </p>
        <p>
          É por isso que a combinação de ferritina baixa com TSH no limite
          superior é um dos padrões que mais procuro. Tratar só a tiroide, com
          uma ferritina de 25, costuma dar mau resultado.
        </p>
      </SEOContentSection>

      <SEOContentSection
        label="O sinal que não se deve ignorar"
        title="Quando a ferritina não sobe, mesmo com suplementação"
      >
        <p>
          Há um cenário que merece atenção diferente de todos os outros: fazer
          suplementação de ferro correctamente, durante três meses ou mais, e a
          ferritina não subir de forma significativa.
        </p>
        <p>
          Quando isso acontece, raramente é falta de ferro na alimentação. Ou
          há uma perda contínua que ninguém contabilizou, ou há um problema de
          absorção. Nas mulheres, a causa mais frequente de perda contínua é
          ginecológica: miomas, pólipos ou endometriose, muitas vezes com
          ciclos que a própria considera normais porque sempre foram assim.
        </p>
        <p>
          Este é um ponto em que a investigação médica entra primeiro. O que
          faço é reconhecer o padrão, dizer com clareza o que está a acontecer, e
          encaminhar para investigação médica com a pergunta certa já formulada.
        </p>
      </SEOContentSection>

      <SEOContentSection label="Tens um valor concreto?" title="Se já sabes o teu número de ferritina">
        <p>
          Esta página explica os sintomas e o que significa ter ferritina baixa com hemoglobina normal. Se o que procuras é interpretar um valor específico, ferritina de 18, 25, 35 ou 40, e perceber a partir de que número deixa de ser suficiente numa mulher, o artigo{" "}
          <Link to="/blog/ferritina-baixa" className="text-amber hover:text-amber-light underline transition-colors">
            ferritina baixa em mulheres: quando normal não chega
          </Link>{" "}
          percorre os valores um a um.
        </p>
      </SEOContentSection>

      <SEOCalculator
        label="Ferramenta"
        title="Verifica o teu valor de ferritina"
        intro="Introduz o valor do teu último exame e recebe uma leitura baseada em intervalos funcionais."
        fields={[
          { label: "Ferritina (ng/mL)", placeholder: "Ex: 28" },
          { label: "Hemoglobina (g/dL)", placeholder: "Ex: 13.2", optional: true },
        ]}
        onCalculate={ferritinCalc}
        bg="almond"
      />

      <SEOPatternCards
        label="Contexto clínico"
        title="Quando vale a pena investigar mais"
        patterns={patterns}
      />

      <SEOImpactQuote quote="A ferritina raramente deve ser avaliada isoladamente. O padrão mais informativo inclui a combinação com outros biomarcadores." />

      <SEOPatternCards
        label="Causas"
        title="Porque a ferritina baixa é tão comum em mulheres"
        patterns={causes}
        bg="almond"
      />

      <FAQSection />

      <SEOCTA
        title="Os teus exames podem estar normais. Mas o teu corpo pode estar a pedir atenção."
        subtitle="A avaliação funcional analisa ferritina em conjunto com outros 16 biomarcadores, e mostra padrões que os intervalos convencionais não identificam."
      />
    </SEOPageLayout>
  );
};

export default FerritinaBaixa;
