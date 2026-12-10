import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { LeadMagnetPopup } from "./components/v2/leadmagnet/LeadMagnetPopup";
import { HelmetProvider } from "react-helmet-async";
import SEOCanonical from "./components/SEOCanonical";
import { Suspense } from "react";
import { pagina, precarregar } from "./lib/pagina";

/* Cada pagina e um ficheiro separado (29/11/2026): o telemovel so descarrega
   o codigo da pagina que abriu, em vez do site inteiro. O main.tsx carrega a
   pagina de entrada antes de desenhar, por isso nao ha ecra em branco. */
const IndexV2 = pagina(() => import("./pages/IndexV2"));
const IndexV3 = pagina(() => import("./pages/IndexV3"));
const ConsultaInicial = pagina(() => import("./pages/ConsultaInicial"));
const NotFound = pagina(() => import("./pages/NotFound"));
const AvisoLegal = pagina(() => import("./pages/AvisoLegal"));
const PoliticaPrivacidade = pagina(() => import("./pages/PoliticaPrivacidade"));
const TermosUtilizacao = pagina(() => import("./pages/TermosUtilizacao"));
const BlogPage = pagina(() => import("./pages/BlogPage"));
const BlogArticle = pagina(() => import("./pages/BlogArticle"));
const Metodo = pagina(() => import("./pages/Metodo"));
const SobreNova = pagina(() => import("./pages/SobreV3"));
const Avaliacao = pagina(() => import("./pages/Avaliacao"));
const FerritinaBaixa = pagina(() => import("./pages/FerritinaBaixa"));
const Recursos = pagina(() => import("./pages/Recursos"));
const Links = pagina(() => import("./pages/Links"));
const VitaminaD = pagina(() => import("./pages/VitaminaD"));
const InsulinaJejum = pagina(() => import("./pages/InsulinaJejum"));
const FadigaExamesNormais = pagina(() => import("./pages/FadigaExamesNormais"));
const PerimenopausaSintomas = pagina(() => import("./pages/PerimenopausaSintomas"));
const TshNormal = pagina(() => import("./pages/TshNormal"));
const MedicinaFuncional = pagina(() => import("./pages/MedicinaFuncional"));
const MedicinaFuncionalVsConvencional = pagina(() => import("./pages/MedicinaFuncionalVsConvencional"));
const PequenosAlmocosRicosProteina = pagina(() => import("./pages/PequenosAlmocosRicosProteina"));
const ExamesNormaisMasSintomas = pagina(() => import("./pages/ExamesNormaisMasSintomas"));
const SegundaOpiniaoAnalises = pagina(() => import("./pages/SegundaOpiniaoAnalises"));
const Testemunhos = pagina(() => import("./pages/Testemunhos"));
const Aletheia = pagina(() => import("./pages/Aletheia"));
const GuiaSaciedade = pagina(() => import("./pages/GuiaSaciedade"));
const GuiaSono = pagina(() => import("./pages/GuiaSono"));
const Maya = pagina(() => import("./pages/Maya"));
const EnglishConsultations = pagina(() => import("./pages/EnglishConsultations"));

export const rotasPaginas = [
  ["/", IndexV3],
  ["/v2", IndexV2],
  ["/consulta-inicial", ConsultaInicial],
  ["/metodo", Metodo],
  ["/sobre", SobreNova],
  ["/avaliacao", Avaliacao],
  ["/aviso-legal", AvisoLegal],
  ["/politica-privacidade", PoliticaPrivacidade],
  ["/termos-utilizacao", TermosUtilizacao],
  ["/blog", BlogPage],
  ["/blog/:slug", BlogArticle],
  ["/ferritina-baixa-sintomas", FerritinaBaixa],
  ["/recursos", Recursos],
  ["/links", Links],
  ["/vitamina-d-valores-funcionais", VitaminaD],
  ["/insulina-jejum-o-que-significa", InsulinaJejum],
  ["/fadiga-exames-normais", FadigaExamesNormais],
  ["/perimenopausa-sintomas", PerimenopausaSintomas],
  ["/segunda-opiniao-analises-normais", SegundaOpiniaoAnalises],
  ["/testemunhos", Testemunhos],
  ["/tsh-normal-mas-com-sintomas", TshNormal],
  ["/medicina-funcional", MedicinaFuncional],
  ["/medicina-funcional-vs-convencional", MedicinaFuncionalVsConvencional],
  ["/pequenos-almocos-ricos-em-proteina", PequenosAlmocosRicosProteina],
  ["/exames-normais-mas-sintomas", ExamesNormaisMasSintomas],
  ["/aletheia", Aletheia],
  ["/guia-saciedade", GuiaSaciedade],
  ["/guia-sono", GuiaSono],
  ["/maya", Maya],
  ["/english-consultations", EnglishConsultations],
  ["*", NotFound],
] as const;

export const precarregarPagina = (pathname: string) => precarregar(rotasPaginas, pathname);

const queryClient = new QueryClient();

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <SEOCanonical />
          <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<IndexV3 />} />
            <Route path="/v2" element={<IndexV2 />} />
            <Route path="/consulta-inicial" element={<ConsultaInicial />} />
            <Route path="/metodo" element={<Metodo />} />
            <Route path="/sobre" element={<SobreNova />} />
            <Route path="/avaliacao" element={<Avaliacao />} />
            <Route path="/aviso-legal" element={<AvisoLegal />} />
            <Route path="/politica-privacidade" element={<PoliticaPrivacidade />} />
            <Route path="/termos-utilizacao" element={<TermosUtilizacao />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/blog/:slug" element={<BlogArticle />} />
            <Route path="/ferritina-baixa-sintomas" element={<FerritinaBaixa />} />
            <Route path="/recursos" element={<Recursos />} />
            <Route path="/links" element={<Links />} />
            <Route path="/vitamina-d-valores-funcionais" element={<VitaminaD />} />
            <Route path="/vitamina-d" element={<Navigate to="/vitamina-d-valores-funcionais" replace />} />
            <Route path="/insulina-jejum-o-que-significa" element={<InsulinaJejum />} />
            <Route path="/fadiga-exames-normais" element={<FadigaExamesNormais />} />
            <Route path="/perimenopausa-sintomas" element={<PerimenopausaSintomas />} />
            <Route path="/segunda-opiniao-analises-normais" element={<SegundaOpiniaoAnalises />} />
            <Route path="/testemunhos" element={<Testemunhos />} />
            <Route path="/tsh-normal-mas-com-sintomas" element={<TshNormal />} />
            <Route path="/medicina-funcional" element={<MedicinaFuncional />} />
            <Route path="/medicina-funcional-vs-convencional" element={<MedicinaFuncionalVsConvencional />} />            <Route path="/pequenos-almocos-ricos-em-proteina" element={<PequenosAlmocosRicosProteina />} />
            <Route path="/exames-normais-mas-sintomas" element={<ExamesNormaisMasSintomas />} />
            <Route path="/pequenos-almocos-com-proteina-energia-equilibrio-hormonal-e-simplicidade-para-mulheres-em-peri-e-menopausa" element={<Navigate to="/pequenos-almocos-ricos-em-proteina" replace />} />
            <Route path="/aletheia" element={<Aletheia />} />
            <Route path="/guia-saciedade" element={<GuiaSaciedade />} />
            <Route path="/guia-sono" element={<GuiaSono />} />
            <Route path="/maya" element={<Maya />} />
            <Route path="/english-consultations" element={<EnglishConsultations />} />
            <Route path="/en" element={<Navigate to="/english-consultations" replace />} />
            <Route path="/especialidades/medicina-funcional/" element={<Navigate to="/medicina-funcional" replace />} />
            <Route path="/especialidades/" element={<Navigate to="/medicina-funcional" replace />} />
            
            <Route path="/insulina-jejum" element={<Navigate to="/insulina-jejum-o-que-significa" replace />} />
            <Route path="/pequenos-almocos-ricos-em-proteina-comeca-o-dia-com-energia-e-saude" element={<Navigate to="/pequenos-almocos-ricos-em-proteina" replace />} />
            <Route path="/pequenos-almocos-ricos-em-proteina-comeca-o-dia-com-energia-e-saude/" element={<Navigate to="/pequenos-almocos-ricos-em-proteina" replace />} />
            <Route path="/10-formas-de-estimular-o-nervo-vago-e-reequilibrar-o-sistema-nervoso" element={<Navigate to="/blog/nervo-vago-como-ativar-mulher" replace />} />
            <Route path="/adeus-obstipacao-dicas-naturais-para-um-intestino-feliz/" element={<Navigate to="/blog/intestino-preso-nao-e-um-problema-de-fibra-e-um-problema-hormonal" replace />} />
            <Route path="/nsdr-descanso-profundo-sem-dormir-para-melhorar-saude-e-produtividade/" element={<Navigate to="/blog/nervo-vago-como-ativar-mulher" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <LeadMagnetPopup />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
