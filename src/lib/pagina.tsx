import { lazy, type ComponentType } from "react";
import { matchPath } from "react-router-dom";

type Modulo = { default: ComponentType<object> };
export type Pagina = ComponentType<object> & { carregar: () => Promise<Modulo> };

/* Como React.lazy, mas se a pagina ja foi carregada desenha-a logo, sem
   passar pelo Suspense. Assim a pagina de entrada (carregada no main.tsx
   antes do render) substitui o HTML estatico sem piscar. */
export function pagina(importar: () => Promise<Modulo>): Pagina {
  let Componente: ComponentType<object> | null = null;
  let pedido: Promise<Modulo> | null = null;
  const carregar = () =>
    (pedido ??= importar().then((m) => {
      Componente = m.default;
      return m;
    }));
  const Preguicosa = lazy(carregar);
  const P = ((props: object) =>
    Componente ? <Componente {...props} /> : <Preguicosa {...props} />) as Pagina;
  P.carregar = carregar;
  return P;
}

export async function precarregar(
  rotas: ReadonlyArray<readonly [string, Pagina]>,
  pathname: string,
) {
  const rota = rotas.find(([path]) => matchPath({ path, end: true }, pathname));
  if (!rota) return;
  try {
    await rota[1].carregar();
  } catch {
    /* se falhar, o Suspense trata no render */
  }
}
