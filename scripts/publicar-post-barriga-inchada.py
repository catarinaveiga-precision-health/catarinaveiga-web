#!/usr/bin/env python3
"""Publica no Sanity o artigo da barriga inchada ao fim do dia.

Uso:
  python3 scripts/publicar-post-barriga-inchada.py --ver      # só mostra o JSON, não publica
  SANITY_TOKEN=sk... python3 scripts/publicar-post-barriga-inchada.py

Usa três blocos especiais que o editor do Sanity não cria (tabela,
listaSinais, fechoConsulta). O site desenha-os em src/pages/BlogArticle.tsx
e no HTML estático (scripts/prerender.mjs). Publicar só DEPOIS de o código
com esses blocos estar no ar; e voltar a publicar o site a seguir, para o
artigo entrar no HTML estático e no sitemap.
createOrReplace: correr de novo substitui o artigo (idempotente).
"""
import json
import os
import secrets
import sys
import urllib.request

PROJECT = "3zvde3ro"
DATASET = "production"
AUTHOR_REF = "b98c3ecc-4471-42d8-b609-e58601dd5d10"
POST_ID = "post-barriga-inchada-2026"
SLUG = "barriga-inchada-fim-do-dia"
TITLE = "Barriga inchada ao fim do dia: quando o problema não é o que comes"
EXCERPT = ("Acordas com a barriga lisa e à noite pareces grávida? As causas mais comuns, "
           "os sinais que pedem médico e o que avaliar antes de cortar mais alimentos.")
PUBLISHED_AT = "2026-12-07T09:00:00Z"


def k():
    return secrets.token_hex(6)


def span(text, marks=None):
    return {"_key": k(), "_type": "span", "text": text, "marks": marks or []}


def block(children, style="normal", mark_defs=None, list_item=None):
    b = {"_key": k(), "_type": "block", "style": style, "children": children, "markDefs": mark_defs or []}
    if list_item:
        b["listItem"] = list_item
        b["level"] = 1
    return b


def p(text):
    return block([span(text)])


def h2(text):
    return block([span(text)], style="h2")


def h3(text):
    return block([span(text)], style="h3")


def bullet(text):
    return block([span(text)], list_item="bullet")


def rich(*parts, list_item=None):
    """parts: str (texto), ("b", texto) (negrito) ou ("a", texto, href) (ligação)."""
    children, defs = [], []
    for part in parts:
        if isinstance(part, str):
            children.append(span(part))
        elif part[0] == "b":
            children.append(span(part[1], ["strong"]))
        elif part[0] == "a":
            key = k()
            defs.append({"_key": key, "_type": "link", "href": part[2]})
            children.append(span(part[1], [key]))
    return block(children, mark_defs=defs, list_item=list_item)


body = []

# ── Resposta direta ─────────────────────────────────────────────
body.append(rich(("b", "Se a tua barriga está lisa de manhã e vai inchando até à noite, o mais provável é haver gases a fermentar ou presos no intestino, e não gordura a acumular."),
                 " As causas mais comuns são o intestino lento, a fermentação de certos alimentos, um desequilíbrio na flora intestinal (incluindo o SIBO), a fase do ciclo menstrual e o stress. Cortar alimentos às cegas raramente resolve. O que resolve é perceber qual destes mecanismos é o teu."))
body.append(p("Não estás sozinha. Num estudo com mais de 51 mil pessoas em 26 países, quase 18% diziam sentir a barriga inchada pelo menos uma vez por semana, e as mulheres tinham cerca do dobro da probabilidade dos homens [1]."))
body.append(p("Antes de mais nada: se o inchaço vem com algum dos sinais da secção \"Quando ir ao médico primeiro\", mais abaixo, fala com o teu médico antes de qualquer outra abordagem."))

# ── Inchaço ou gordura ──────────────────────────────────────────
body.append(h2("Inchaço ou gordura abdominal?"))
body.append(p("São duas coisas diferentes, e confundi-las leva a fazer dieta quando o problema é outro."))
body.append({
    "_key": k(), "_type": "tabela",
    "titulo": "Como distinguir",
    "colunas": ["", "Inchaço (distensão)", "Gordura abdominal"],
    "linhas": [
        {"_key": k(), "celulas": ["Muda ao longo do dia", "Sim, piora à tarde e à noite", "Não"]},
        {"_key": k(), "celulas": ["Ao acordar", "Barriga mais lisa", "Igual"]},
        {"_key": k(), "celulas": ["Ao toque", "Tensa, por vezes dorida", "Mole"]},
        {"_key": k(), "celulas": ["Melhora com gases ou com evacuar", "Muitas vezes", "Não"]},
    ],
})
body.append(p("Se te reconheces na coluna do inchaço, continua a ler."))

body.append({
    "_key": k(), "_type": "listaSinais",
    "titulo": "Reconheces este padrão?",
    "itens": [
        "Acordas com a barriga lisa e à noite as calças apertam",
        "O inchaço aparece pouco tempo depois de comer",
        "Tens gases frequentes ou ruídos na barriga",
        "Sentes que a evacuação fica incompleta",
        "Incha mais na semana antes do período",
        "Já cortaste glúten, leite ou leguminosas e continuas inchada",
    ],
    "nota": "Se te reconheces em três ou mais, o inchaço tem um padrão, e um padrão pode ser investigado.",
})

# ── Causas ──────────────────────────────────────────────────────
body.append(h2("As causas mais comuns"))
body.append(rich(("b", "1. Intestino lento. "),
                 "Quando as fezes demoram a sair, as bactérias têm mais tempo para fermentar o que lá está, e os gases ficam presos. Muita gente com inchaço \"não tem prisão de ventre\", mas evacua de forma incompleta. Escrevi sobre isto em ",
                 ("a", "intestino preso não é um problema de fibra", "/blog/intestino-preso-nao-e-um-problema-de-fibra-e-um-problema-hormonal"),
                 "."))
body.append(rich(("b", "2. Fermentação de alguns alimentos. "),
                 "Certos hidratos de carbono (os FODMAP, presentes em algumas leguminosas, trigo, cebola, alho, maçã, e a lactose em quem não a digere bem) fermentam mais. Não são alimentos \"maus\". O problema costuma ser a quantidade, a combinação e o estado do teu intestino nesse momento."))
body.append(rich(("b", "3. Desequilíbrio da flora intestinal e SIBO. "),
                 "No SIBO há bactérias a mais no intestino delgado, onde não deviam estar em tanta quantidade. É típico o inchaço aparecer pouco tempo depois de comer e piorar ao longo do dia, mesmo com refeições \"saudáveis\". Quando há bactérias que produzem metano, o intestino tende a ficar mais lento [4]."))
body.append(rich(("b", "4. Hormonas e ciclo menstrual. "),
                 "Muitas mulheres incham mais nos dias antes e durante o período. Os sintomas digestivos tendem a aumentar quando o estrogénio e a progesterona descem, o que acontece antes da menstruação e também na perimenopausa [5]. Num estudo com mulheres saudáveis, 73% tinham pelo menos um sintoma digestivo antes ou durante o período [6]. Vê também ",
                 ("a", "progesterona baixa e fase lútea", "/blog/progesterona-baixa-sintomas-fase-lutea"),
                 " e ",
                 ("a", "sintomas da perimenopausa", "/perimenopausa-sintomas"),
                 "."))
body.append(rich(("b", "5. Stress e sistema nervoso. "),
                 "O intestino é controlado em grande parte pelo sistema nervoso. Comer à pressa, em frente ao computador ou em estado de alerta abranda a digestão e torna a barriga mais sensível. Há ainda um padrão em que o diafragma desce e os músculos da barriga relaxam depois de comer, o que empurra a barriga para fora. Os consensos médicos recomendam respiração diafragmática para este caso [2][3]. Escrevi sobre isto em ",
                 ("a", "nervo vago: como o ativar", "/blog/nervo-vago-como-ativar-mulher"),
                 "."))
body.append(rich(("b", "6. Digestão no estômago. "),
                 "Refluxo, azia ou sentires-te cheia com pouca comida indicam que o problema pode começar antes do intestino."))
body.append(p("Na prática, raramente é só uma causa. É por isso que tantas pessoas experimentam tirar o glúten, depois o leite, depois as leguminosas, e continuam inchadas."))

# ── Sinais de alarme ────────────────────────────────────────────
body.append(h2("Quando ir ao médico primeiro"))
body.append(rich("Fala com o teu médico de família ou gastroenterologista ", ("b", "antes"), " de qualquer mudança se tiveres:"))
for t in [
    "perda de peso sem explicação",
    "sangue nas fezes ou fezes pretas",
    "vómitos persistentes ou dificuldade em engolir",
    "anemia ou ferro baixo sem causa conhecida",
    "febre, ou dor que te acorda de noite",
    "inchaço persistente, quase diário, que começou recentemente, sobretudo depois dos 50 anos",
    "história familiar de cancro do intestino, do ovário ou de doença celíaca",
    "mudança recente e mantida no ritmo do intestino",
]:
    body.append(bullet(t))
body.append(p("Estes sinais não querem dizer que seja grave, mas precisam de ser avaliados por um médico. Se ainda nunca fizeste análises para a doença celíaca, vale a pena pedi-las: as recomendações para quem tem inchaço incluem excluí-la com uma análise ao sangue [3]."))

# ── Consulta ────────────────────────────────────────────────────
body.append(h2("O que costumo avaliar numa consulta"))
body.append(p("Muitas das pessoas que me procuram por causa do inchaço já fizeram dietas de exclusão e já foram a outras consultas antes de chegar."))
body.append(p("Na consulta inicial (online, 90 minutos) olho para:"))
body.append(rich(("b", "o padrão do inchaço: "), "a que horas aparece, depois de quê, se muda com o ciclo", list_item="bullet"))
body.append(rich(("b", "o intestino: "), "frequência, forma das fezes, sensação de evacuação incompleta", list_item="bullet"))
body.append(rich(("b", "as análises que já tens: "), "incluindo ferro, ferritina, tiroide e glicemia, lidas com intervalos funcionais", list_item="bullet"))
body.append(rich(("b", "o contexto: "), "antibióticos no passado, infeções intestinais, stress, sono, medicação e suplementos", list_item="bullet"))
body.append(rich(("b", "as hormonas: "), "ciclo, perimenopausa, contraceção", list_item="bullet"))
body.append(p("Se fizer falta, posso prescrever exames específicos: o teste respiratório ao SIBO (que mede hidrogénio e metano), a análise do microbioma GI360 ou o teste de ácidos orgânicos. Não peço exames por defeito. Só fazem sentido quando o resultado muda o que vamos fazer."))
body.append(p("Recebes um plano escrito até 48 horas depois da consulta, com hipóteses, prioridades e próximos passos. Depois há uma segunda consulta de 60 minutos para ajustar."))

# ── FAQ (o site gera o FAQPage a partir de h2 "Perguntas frequentes" + h3) ──
body.append(h2("Perguntas frequentes"))
FAQ = [
    ("A barriga inchada é sempre sinal de intolerância alimentar?",
     "Não. Muitas vezes a pessoa reage a vários alimentos porque o intestino está lento ou a flora está desequilibrada, e não por ter uma intolerância a cada um deles. Por isso tirar alimentos um a um costuma dar resultados curtos."),
    ("Devo fazer a dieta FODMAP sozinha?",
     "A dieta baixa em FODMAP é das abordagens com melhores resultados no inchaço associado ao cólon irritável [7]. Mas é restritiva e não foi pensada para durar meses: tem três fases (retirar, reintroduzir e personalizar), e as recomendações médicas sugerem fazê-la com acompanhamento profissional [3]. Sem a reintrodução, acabas a comer cada vez menos variedade, o que também prejudica a flora intestinal."),
    ("Porque é que incho mais antes do período?",
     "Os sintomas digestivos tendem a piorar quando o estrogénio e a progesterona descem, nos dias antes e durante a menstruação [5]. Se o inchaço segue sempre o ciclo, isso é uma pista importante para a consulta."),
    ("Preciso de fazer um teste ao microbioma ou ao SIBO?",
     "Nem sempre. Sem sinais de alarme, muitas vezes a história clínica e as análises que já tens chegam para definir os primeiros passos [2]. Quando o padrão o justifica, posso prescrever o teste respiratório ao SIBO (hidrogénio e metano), o GI360 ou os ácidos orgânicos."),
    ("Os probióticos ajudam no inchaço?",
     "Os resultados dos estudos são contraditórios: a associação americana de gastrenterologia não os recomenda para o inchaço, e o consenso europeu admite-os em alguns casos [2][3]. Tomar um probiótico ao acaso raramente resolve. Primeiro é preciso perceber o mecanismo."),
    ("A consulta é presencial?",
     "Por agora é só online, para Portugal e para o estrangeiro, em português ou inglês."),
]
for q, a in FAQ:
    body.append(h3(q))
    body.append(p(a))

# ── Fecho com botão ─────────────────────────────────────────────
body.append({
    "_key": k(), "_type": "fechoConsulta",
    "titulo": "O teu inchaço tem um padrão. Vamos perceber qual.",
    "texto": "Se já experimentaste cortar alimentos sem resultado, a consulta inicial serve para perceber qual dos mecanismos está a pesar mais no teu caso.",
    "botao": "Marcar consulta",
    "origem": "artigo-barriga-inchada",
    "alternativa": "Ainda não sabes se é para ti?",
    "alternativaTexto": "Começa pela autoavaliação gratuita",
    "alternativaHref": "/avaliacao",
})

# ── Referências ─────────────────────────────────────────────────
body.append(h2("Referências"))
REFS = [
    ("Ballou S, et al. Prevalence and associated factors of bloating: results from the Rome Foundation Global Epidemiology Study. Gastroenterology. 2023;165(3):647-655. ", "https://doi.org/10.1053/j.gastro.2023.05.049"),
    ("Melchior C, et al. European consensus on functional bloating and abdominal distension: ESNM/UEG recommendations for clinical management. United European Gastroenterol J. 2025;13(9):1613-1651. ", "https://doi.org/10.1002/ueg2.70098"),
    ("Moshiree B, Drossman D, Shaukat A. AGA clinical practice update on evaluation and management of belching, abdominal bloating, and distention: expert review. Gastroenterology. 2023;165(3):791-800. ", "https://doi.org/10.1053/j.gastro.2023.04.039"),
    ("Rezaie A, et al. Hydrogen and methane-based breath testing in gastrointestinal disorders: the North American consensus. Am J Gastroenterol. 2017;112(5):775-784. ", "https://doi.org/10.1038/ajg.2017.46"),
    ("Heitkemper MM, Chang L. Do fluctuations in ovarian hormones affect gastrointestinal symptoms in women with irritable bowel syndrome? Gend Med. 2009;6 Suppl 2:152-167. ", "https://doi.org/10.1016/j.genm.2009.03.004"),
    ("Bernstein MT, et al. Gastrointestinal symptoms before and during menses in healthy women. BMC Womens Health. 2014;14:14. ", "https://doi.org/10.1186/1472-6874-14-14"),
    ("Black CJ, Staudacher HM, Ford AC. Efficacy of a low FODMAP diet in irritable bowel syndrome: systematic review and network meta-analysis. Gut. 2022;71(6):1117-1126. ", "https://doi.org/10.1136/gutjnl-2021-325214"),
]
for txt, doi in REFS:
    body.append(rich(txt, ("a", "DOI", doi), list_item="number"))

body.append(rich(("b", "Nota: "), "Este conteúdo é informativo e não substitui o diagnóstico médico. Catarina Veiga, Functional Medicine Practitioner, cédulas profissionais ACSS C-006754 e 0500786."))

doc = {
    "_id": POST_ID,
    "_type": "post",
    "title": TITLE,
    "slug": {"_type": "slug", "current": SLUG},
    "publishedAt": PUBLISHED_AT,
    "author": {"_type": "reference", "_ref": AUTHOR_REF},
    "excerpt": EXCERPT,
    "body": body,
}

if "--ver" in sys.argv:
    print(json.dumps(doc, ensure_ascii=False, indent=2))
    sys.exit(0)

TOKEN = os.environ.get("SANITY_TOKEN")
if not TOKEN:
    sys.exit("Falta SANITY_TOKEN no ambiente.")

mut = {"mutations": [{"createOrReplace": doc}]}
req = urllib.request.Request(
    f"https://{PROJECT}.api.sanity.io/v2024-01-01/data/mutate/{DATASET}",
    data=json.dumps(mut).encode(), method="POST",
    headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
print(json.load(urllib.request.urlopen(req)))
print(f"OK: https://www.catarinaveiga.com/blog/{SLUG} (o HTML estático e o sitemap só depois de publicar o site de novo)")
