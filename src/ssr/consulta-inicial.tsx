/* Usado so no build (scripts/prerender.mjs): desenha a consulta inicial em
   HTML para o telemovel a mostrar logo, antes do JavaScript. Depois o React
   substitui-a pela mesma pagina. Gerado a cada build, nunca fica desatualizado. */
import { renderToString } from "react-dom/server";
import { HelmetProvider, type HelmetServerState } from "react-helmet-async";
import ConsultaInicial from "../pages/ConsultaInicial";

export function render() {
  const helmetContext: { helmet?: HelmetServerState } = {};
  const html = renderToString(
    <HelmetProvider context={helmetContext}>
      <ConsultaInicial />
    </HelmetProvider>,
  );
  return { html, head: helmetContext.helmet?.link.toString() ?? "" };
}
