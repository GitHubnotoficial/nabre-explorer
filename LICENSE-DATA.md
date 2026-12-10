# Licences for data

The source code is licensed separately under the MIT licence (`LICENSE`). The data in this package fall under
three groups.

## 1. CC BY-SA 4.0 — the two converted cross-reference layers

**Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**:
https://creativecommons.org/licenses/by-sa/4.0/

These layers were converted to NABRE verse numbering with the Copenhagen Alliance versification mappings, whose
data are licensed CC BY-SA 4.0. To respect that licence's share-alike condition, both layers are released under
the same licence. Adaptations of them must also be released under CC BY-SA 4.0.

- `curated_links.csv` and the curated links embedded in `NABRE-Explorer.html` and `La-red-de-la-Biblia.html`:
  derived from the OpenBible.info cross-reference dataset compiled by Steve Smith (CC-BY 4.0,
  https://www.openbible.info/labs/cross-references/), converted with `data/versification_eng.json`.
- `haydock_links.csv` and the Haydock / Douay-Rheims links embedded in both views: derived from Catholic Cross
  References (public domain, Unlicense, https://github.com/jesuslovestyler/Catholic-Cross-References), which
  transcribes the references of Haydock's Catholic Bible (1811–1814) and the original Douay-Rheims (1582,
  1609–1610), converted with `data/versification_vul.json`. The underlying references remain public domain.

Conversion © 2026 Isaac Gerardo Daniel Romero Alviarez.

Attribution: "NABRE Explorer v1.0.0 by Isaac Gerardo Daniel Romero Alviarez, CC BY-SA 4.0; cross-references from
OpenBible.info (Steve Smith, CC-BY 4.0) and from Catholic Cross References (public domain); verse mappings by the
Copenhagen Alliance (CC BY-SA 4.0)."

## 2. CC-BY 4.0 — the author's own data

**Creative Commons Attribution 4.0 International (CC-BY 4.0)**: https://creativecommons.org/licenses/by/4.0/

These do not use the verse mappings.

- `computed_links.csv` and the computed links embedded in both views
  © 2026 Isaac Gerardo Daniel Romero Alviarez.
- The per-book statistics embedded in both views
  © 2026 Isaac Gerardo Daniel Romero Alviarez.

Attribution: "NABRE Explorer v1.0.0 by Isaac Gerardo Daniel Romero Alviarez, CC-BY 4.0."

## 3. Redistributed unmodified, under their own licences

- `legacy/openbible_cross_references_2026-10-12.txt`: the OpenBible.info file (CC-BY 4.0, Steve Smith).
- `data/ccr/`: Catholic Cross References, commit aa1b6ab — public domain (Unlicense, `data/ccr/LICENSE_UNLICENSE.txt`).
- `data/versification_eng.json`, `data/versification_vul.json`: Copenhagen Alliance versification mappings,
  commit 519af77 (https://github.com/Copenhagen-Alliance/versification-specification) — data CC BY-SA 4.0
  (`data/COPENHAGEN_ALLIANCE_LICENSE.md`).

The Bible text (New American Bible Revised Edition, © 2010, 1991, 1986, 1970
Confraternity of Christian Doctrine) is **not** included and is not covered by any of these licences.
