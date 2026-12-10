# legacy/ — the preliminary pipeline (October 2026)

`prepare.cs` is the original pipeline of the preliminary, unpublished build of NABRE Explorer
(15–17 October 2026). It is kept unmodified for the record and is verified to reproduce that build exactly.

What it does:

1. Cleans verse texts (strips chapter and psalm headings; **keeps section titles**, hence 822,838 words).
2. Detects the per-psalm verse offsets (the NABRE numbers psalm titles as verses; 63 psalms).
3. **Maps the OpenBible.info cross-references onto NABRE versification** — Psalm offsets, Malachi 4 → 3:19–24,
   Joel 2:28–32 → 3:1–5 and Joel 3 → 4, Daniel 3:24 ff. → 3:91 ff.; ranges expanded (at most 12 verses);
   2,963 references outside NABRE ranges dropped → **512,318 curated verse pairs**. Because only these books
   are converted, 26,931 of these pairs fall one or more verses off. v1.0.0 does **not** use this layer: it is
   rebuilt by `../build_curated.js` with the complete Copenhagen Alliance mapping (516,483 pairs).
4. Computes the preliminary deuterocanonical layer (2,480 TF-IDF links). v1.0.0 replaces it with
   `../gen_links.js` (2,824 links on heading-free text in November 2026, before rule R2.1; 2,831 in v1.0.0);
   the November build retains 93.4% of these links.

`openbible_cross_references_2026-10-12.txt` is the OpenBible.info cross-reference file used
(CC-BY 4.0, compiled by Steve Smith, https://www.openbible.info/labs/cross-references/):
344,800 lines including the header line = **344,799 references**.

## Run it (Windows, .NET Framework — included with Windows)

```
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /r:System.Web.Extensions.dll /out:prepare.exe prepare.cs
prepare.exe nabre.json openbible_cross_references_2026-10-12.txt out
```

Expected log: `BOOKS: 73 VERSES: 35091` · `WORDS (letter tokens): 822838` · `uniquePairs=512318` ·
`Computed deuterocanonical cross-references: 2480` · `TOTAL cross-references in dataset: 514798`.

**Do not redistribute `out/bible_clean.json`**: it contains the NABRE text (© CCD).
