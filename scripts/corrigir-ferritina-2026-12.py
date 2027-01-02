#!/usr/bin/env python3
"""
Correções ao artigo /blog/ferritina-baixa no Sanity (27/12/2026).

  1. Rushton 2002: sai a frase da medula óssea, que não consta do resumo do artigo.
  2. Queda de cabelo: a citação do Journal of Investigative Dermatology é de Kantor
     (2003), que não encontrou diferença significativa no eflúvio telógeno.
     Passa a citar Rushton 2002.
  3. Dias alternados: Moretti é na Blood (2015), não na Haematologica, e junta-se
     o ensaio de von Siebenthal (2023), igual a /ferritina-baixa-sintomas.

Uso:
  python3 scripts/corrigir-ferritina-2026-12.py              # só mostra o que muda
  SANITY_TOKEN=... python3 scripts/corrigir-ferritina-2026-12.py --aplicar

Sem --aplicar não escreve nada. É idempotente. Se um parágrafo tiver sido editado
entretanto no Sanity, para sem alterar nada.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://3zvde3ro.api.sanity.io/v2024-01-01/data"
APLICAR = "--aplicar" in sys.argv
TOKEN = "".join(os.environ.get("SANITY_TOKEN", "").split())

# _key -> (fragmento do texto antigo, texto novo). *itálico* entre asteriscos.
BLOCOS = {
    "80ce5278d711": (
        "nas reservas da medula",
        "O intervalo funcional que uso vai de 70 a 120 ng/mL. O 70 é o meu critério clínico, apoiado em "
        "Rushton (*Clinical and Experimental Dermatology*, 2002), que o recomenda em mulheres com queda de "
        "cabelo. O teto de 120 vem da minha prática clínica.",
    ),
    "e6016dcac82d": (
        "Journal of Investigative Dermatology",
        "A queda de cabelo não é uma área calva. É cabelo a afinar por toda a cabeça, nas têmporas e no topo. "
        "A ferritina baixa é uma das causas mais frequentes de eflúvio telógeno em mulheres entre os 35 e os "
        "55, e é sistematicamente subdiagnosticada porque a ferritina não entra no painel de rotina para "
        "queda de cabelo. Rushton (*Clinical and Experimental Dermatology*, 2002) recomenda uma ferritina de "
        "70 µg/L (o mesmo que ng/mL) em mulheres com queda de cabelo.",
    ),
    "3af141f1a4cc": (
        "Dias alternados podem resultar melhor",
        "Sobre a frequência: Moretti et al. (*Blood*, 2015) mostraram que uma dose de 60 mg ou mais eleva a "
        "hepcidina nas 24 horas seguintes e reduz a absorção da dose do dia seguinte. Mas absorver melhor cada "
        "dose não quer dizer chegar mais depressa. Num ensaio de 2023 (von Siebenthal et al., "
        "*eClinicalMedicine*), com a mesma quantidade total de ferro, os dias alternados deram a mesma "
        "ferritina e menos queixas digestivas, em seis meses em vez de três. São uma boa opção para quem "
        "tolera mal o ferro.",
    ),
}


def pedir(url, dados=None):
    cab = {"Content-Type": "application/json"}
    if TOKEN:
        cab["Authorization"] = f"Bearer {TOKEN}"
    req = urllib.request.Request(url, data=json.dumps(dados).encode() if dados else None, headers=cab)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        motivo = {401: "token recusado", 403: "token sem permissão de escrita", 409: "artigo editado entretanto"}
        sys.exit(f"Erro {e.code}: {motivo.get(e.code, 'falha do Sanity')}. Nada foi alterado.")


def texto(b):
    return "".join(c.get("text", "") for c in b.get("children", []))


def spans(key, novo):
    return [
        {"_key": f"{key}s{i}", "_type": "span", "marks": ["em"] if i % 2 else [], "text": t}
        for i, t in enumerate(novo.split("*"))
    ]


def corrigir(body):
    """Devolve {_key: children novos} só para os blocos que mudam."""
    por_key = {b.get("_key"): b for b in body}
    mudar = {}
    for key, (antigo, novo) in BLOCOS.items():
        if key not in por_key:
            sys.exit(f"O bloco {key} já não existe. Nada foi alterado.")
        atual = texto(por_key[key])
        if atual == novo.replace("*", ""):
            continue
        if antigo not in atual:
            sys.exit(f"O bloco {key} foi editado entretanto. Nada foi alterado.")
        mudar[key] = spans(key, novo)
        print(f"\nANTES:  {atual}\nDEPOIS: {novo.replace('*', '')}")
    return mudar


def main():
    if APLICAR and not TOKEN:
        sys.exit("Falta o SANITY_TOKEN.")
    q = '*[_type=="post" && slug.current=="ferritina-baixa" && !(_id in path("drafts.**"))][0]'
    post = pedir(f"{BASE}/query/production?query=" + urllib.parse.quote(q))["result"]
    mudar = corrigir(post["body"])
    print(f"\n{len(mudar)} parágrafos a mudar.")
    if not mudar or not APLICAR:
        print("Nada foi escrito.")
        return
    novos = {f'body[_key=="{k}"].children': v for k, v in mudar.items()}
    patch = {"patch": {"id": post["_id"], "ifRevisionID": post["_rev"], "set": novos}}
    r = pedir(f"{BASE}/mutate/production", {"mutations": [patch]})
    print(f"Aplicado. Transação {r.get('transactionId')}.")


if __name__ == "__main__":
    main()
