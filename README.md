# NABRE Explorer v1.0.0

**An open, interactive cross-reference network for the complete 73-book Catholic canon (NABRE text)**

Author: Isaac Gerardo Daniel Romero Alviarez · ORCID [0009-0005-3790-0373](https://orcid.org/0009-0005-3790-0373)
Code: MIT · Cross-reference layers: CC BY-SA 4.0 · Computed links and statistics: CC-BY 4.0 · Bible text: **not distributed** (© CCD)
Paper (English) in the Zenodo deposit · DOI: 10.5281/zenodo.24096475

> **Verse numbering.** OpenBible.info uses English verse numbering; Haydock and the Douay-Rheims use the Vulgate's;
> the NABRE uses the Hebrew one in the Old Testament. This release converts every reference with a complete published
> mapping (Copenhagen Alliance). An earlier internal, unpublished build converted only Psalms, Malachi, Joel and Daniel,
> which would have placed 26,931 OpenBible cross-references (5.3%) one or more verses off; see **Methods in brief**.

---

## What is in this package

| File | What it is |
|---|---|
| `NABRE-Explorer.html` | The explorer: one self-contained HTML file (no Bible text). |
| `La-red-de-la-Biblia.html` | GPU network view of all links (WebGL2): arcs, circle and matrix, search, word search, review mode. No Bible text; it reads your `nabre.json` locally and remembers it in your browser. |
| `curated_links.csv` | OpenBible layer: 516,483 verse pairs in NABRE numbering (`fb,fc,fv,tb,tc,tv,votes`). CC BY-SA 4.0. |
| `haydock_links.csv` | Haydock / Douay-Rheims layer: 15,926 verse pairs in NABRE numbering (`fb,fc,fv,tb,tc,tv,src`; `src` = 1 Haydock margin, 2 Haydock notes, 4 Douay-Rheims margin, summed). Source public domain; this conversion CC BY-SA 4.0. |
| `computed_links.csv` | Computed deuterocanonical layer: 2,831 links (`fb,fc,fv,tb,tc,tv,sim`). CC-BY 4.0. |
| `build_curated.js` | Builds the OpenBible layer with the full English→Hebrew verse mapping. |
| `build_haydock.js` | Builds the Haydock / Douay-Rheims layer with the Vulgate→original verse mapping. |
| `clean_headings.js` | Rule R2 + R2.1: removes every editorial heading and counts pure Bible text. |
| `gen_links.js` | Deterministic generator of the computed layer (TF-IDF cosine). |
| `build_explorer.js` | Builds the explorer from a template, the dataset and the three layers. |
| `verify.js` | Verifies every figure against the public dataset, including all three layers and both views. |
| `data/versification_eng.json`, `data/versification_vul.json` | English→original and Vulgate→original verse mappings, Copenhagen Alliance (data: CC BY-SA 4.0; see `data/COPENHAGEN_ALLIANCE_LICENSE.md`). Unmodified. |
| `data/ccr/` | Catholic Cross References (commit `aa1b6ab`): `haydock-references.json`, `cross-references.json`. Public domain (Unlicense). Unmodified. |
| `tools/validate_haydock.js` | Checks that the Haydock / Douay-Rheims layer lands on the intended verses (shift test). |
| `tools/evaluar_haydock.js`, `tools/gen_links_v2.js` | Evaluation of the computed layer against the Haydock / Douay-Rheims layer, and variants. |
| `tools/add_haydock_red.js` | Adds the Haydock / Douay-Rheims layer to the GPU view. |
| `legacy/` | The October 2026 pipeline (`prepare.cs`) and the OpenBible file, kept for the record. |

Everything runs with [Node.js](https://nodejs.org) 18 or later.

## Key figures (snapshot 768abdb)

| | v1.0.0 |
|---|---:|
| Books · chapters · verses | 73 · 1,328 · 35,091 |
| Pure Bible text (rule R2 / R2.1) | **814,435 words** (98.89% of 7⁷) |
| OpenBible pairs (CC-BY) | **516,483** |
| OpenBible references dropped (out of NABRE range) | 1,129 |
| Haydock / Douay-Rheims pairs (public domain) | **15,926** (8,285 not in OpenBible) |
| Computed links | **2,831** |
| Links in the three layers · distinct verse pairs | **535,240** · 527,586 |
| Default view of the explorer (OpenBible ≥ 6 votes + Haydock / Douay-Rheims + computed) | 158,361 |

## Get the dataset (required)

The NABRE text is © Confraternity of Christian Doctrine and is not included. Download `generated_data/nabre.json`
from the public dataset **pinned at commit `768abdb`**: https://github.com/nirmalben/bible-nabre-json-dataset/tree/768abdb
Known gap in that snapshot: **Tobit 6, Wisdom 12 and Daniel 11 have no verses**, so their references cannot be shown.

## Reproduce everything

```
node build_curated.js nabre.json legacy/openbible_cross_references_2026-10-12.txt curated_links.csv
node build_haydock.js nabre.json haydock_links.csv
node gen_links.js nabre.json computed_links.csv --curated curated_links.csv
node build_explorer.js NABRE-Explorer.html nabre.json computed_links.csv out.html --curated curated_links.csv --haydock haydock_links.csv
node tools/add_haydock_red.js La-red-de-la-Biblia.html haydock_links.csv
node verify.js nabre.json NABRE-Explorer.html
node tools/validate_haydock.js nabre.json haydock_links.csv curated_links.csv
node tools/evaluar_haydock.js nabre.json haydock_links.csv computed_links.csv
```

## Methods in brief

**OpenBible layer.** OpenBible.info cross-references (Steve Smith, CC-BY 4.0; file dated 2026-10-12, 344,799 references)
are converted from English to NABRE numbering with the Copenhagen Alliance mapping (`eng.json`), plus the shift of
Daniel 3:24 ff. to 3:91 ff. for the Greek additions. Ranges are expanded up to 12 verses; repeated pairs add their votes.
Check: converting only Psalms, Malachi, Joel and Daniel (as an earlier internal build did) would produce 26,931 pairs that
share almost no vocabulary (mean Jaccard 0.016; 75% with no word in common), while the pairs placed by the full mapping
score like the unaffected ones (0.044).

**Haydock / Douay-Rheims layer.** Catholic Cross References (public domain) transcribes the marginal references and the
citations in the commentary of Haydock's Catholic Bible (1811–1814) and the margins of the original Douay-Rheims
(Rheims 1582, Douay 1609–1610): 22,229 references, in Douay-Rheims book names and Vulgate numbering. `build_haydock.js`
renames the books and converts verses with the Copenhagen Alliance Vulgate mapping (`vul.json`; e.g. Vulgate Psalm 50 →
Psalm 51, Malachias 4 → Malachi 3:19–24); Daniel 3, 13–14 and Baruch 6 keep the Vulgate numbering, as the NABRE does.
Left out: 2,848 chapter-only references, 1,473 touching Tobit, Judith, Sirach or Esther (the Vulgate follows a different
text there, so verse numbers cannot be converted by number), 21 to 3–4 Esdras, 67 out of NABRE range and 5 self-references.
The remaining 17,815 references give 15,926 verse pairs; 7,641 of them are also in the OpenBible layer.
Check (`tools/validate_haydock.js`): verse pairs that really cross-reference each other share vocabulary, while a pair one
verse off shares about as much as a random pair. Mean Jaccard overlap of the mapped pairs is 0.086; moving one endpoint by
−1 or +1 verse gives 0.026 and 0.030, by ±2 gives 0.021 and 0.023; random pairs give 0.007 (OpenBible pairs: 0.047).
In all 61 books with at least 30 endpoints the overlap peaks at the mapped verse (offset 0).

**Rule R2 / R2.1.** Removes 3,745 editorial headings in total (14,577 words). Of these, 404 (1,706 words) are section titles
that the dataset appends to the **end** of a verse (rule R2.1; e.g. Genesis 12:9 "Abram and Sarai in Egypt"); without them the
count would be 816,141.

**Computed layer.** TF-IDF cosine on R2/R2.1 text; deterministic, produced by `gen_links.js`. It never sees Haydock.

**Evaluation against Haydock / Douay-Rheims** (`tools/evaluar_haydock.js`). Only books whose Vulgate numbering converts
verse by verse can be scored: 1–2 Maccabees, Wisdom, Baruch and the Greek parts of Daniel (1,806 of the 2,831 computed links;
1,022 Haydock / Douay-Rheims pairs). Exact verse pair: 27 links (1.5%); within ±1 verse on both ends: 39 (2.2%); random targets
(5 draws, seed 7): 0 of 9,030. Same chapter pair: 306 (16.9%) against 1.88% for random targets (about 9×). Recall at the exact
verse: 27 of 1,022 (2.6%). This is a lower bound (Haydock is not exhaustive), and it shows the limit plainly: shared vocabulary
finds the right chapters far more often than the right verses. Removing proper names lowers precision (22 exact matches, 1.0%);
simple stemming finds more (31) at lower precision (1.2%). The 7-pair test of the paper remains 0/7.
An earlier, unpublished evaluation reported 7.7% "at verse level"; it approximated Tobit, Judith, Sirach and Esther and counted a
match when the chapters agreed and the verse was within ±1 on one end only. It was replaced by the exact evaluation above.

## Attribution and licences

- OpenBible layer: OpenBible.info, compiled by Steve Smith, CC-BY 4.0.
- Haydock / Douay-Rheims layer: Catholic Cross References (Haydock's Catholic Bible, 1811–1814; Douay-Rheims, 1582 and 1609–1610), public domain (Unlicense).
- Verse mappings: Copenhagen Alliance versification mappings (data CC BY-SA 4.0, code Apache 2.0), redistributed unmodified.
- `curated_links.csv` and `haydock_links.csv` (and their copies in both views): CC BY-SA 4.0, because they were converted with the Copenhagen Alliance mappings, whose data are CC BY-SA 4.0. See `LICENSE-DATA.md`.
- Computed links and derived statistics: © Isaac Gerardo Daniel Romero Alviarez, CC-BY 4.0.
- Code: © Isaac Gerardo Daniel Romero Alviarez, MIT. The GPU view, `build_curated.js`, `build_haydock.js`, the evaluation tools and the data audit were written with the help of Claude (Anthropic).
- Bible text: New American Bible Revised Edition © 2010, 1991, 1986, 1970 CCD. Not included.

## Cite

```
Romero Alviarez, I. G. D. (2026). NABRE Explorer: an open cross-reference network
for the complete 73-book Catholic canon (v1.0.0). Zenodo.
https://doi.org/10.5281/zenodo.24096475
```

---

## Resumen en español

NABRE Explorer v1.0.0 es una red abierta de referencias cruzadas para los 73 libros del canon católico (texto NABRE), con tres
capas: OpenBible (516.483 pares), las referencias de la Biblia de Haydock y de la Douay-Rheims (15.926 pares, dominio público)
y una capa computada del deuterocanon (2.831 enlaces). Todas se convierten a la numeración de la NABRE con los mapeos completos
de Copenhagen Alliance, y una prueba de desplazamiento confirma que caen en el versículo correcto. La regla de texto puro da
814.435 palabras (98,89 % de 7⁷). Frente a Haydock, la capa computada acierta el par de capítulos unas 9 veces más que el azar,
pero el versículo exacto solo en el 1,5 % de los casos.
