import { Button } from "@/components/ui/button";
import { acuityUrl } from "@/lib/acuity";
import { useLanguage } from "@/contexts/LanguageContext";

/* Barra fixa de marcação em telemóvel. É um link direto para o Acuity (e não
   um botão que abre um modal): o modal só existia montado em duas páginas, e
   nas restantes o botão não fazia nada. Como link, o clique é contado pelo
   listener de marcar_consulta em src/lib/analytics.ts. */
const MobileCTA = () => {
  const { t } = useLanguage();
  return (
    <div className="sticky-cta-mobile">
      <Button asChild variant="hero" className="w-full">
        <a href={acuityUrl("barra-mobile")}>{t("mobilecta.text")}</a>
      </Button>
    </div>
  );
};

export default MobileCTA;
