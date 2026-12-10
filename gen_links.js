#!/usr/bin/env node
/* gen_links.js — NABRE Explorer v1.0.0 · generador abierto de la capa computada
 *
 * Calcula enlaces de referencia cruzada para el deuterocanon con similitud TF-IDF coseno.
 *   Texto:      versículos del conjunto de datos, limpiados con la regla R2 (clean_headings.js):
 *               sin encabezados editoriales.
 *   Tokens:     secuencias de letras en minúscula; se descartan palabras vacías (STOP) y de una letra.
 *   Pesos:      tf = 1 + ln(frecuencia en el versículo); idf = ln(N / df); vectores normalizados (L2).
 *   Índice:     solo términos presentes en ≤ 2,500 versículos («términos distintivos»).
 *   Fuentes:    los versículos de los 7 libros deuterocanónicos y las adiciones griegas de Ester
 *               (versículos que las contienen) y de Daniel (3:24-90, 13 y 14).
 *   Admisión:   similitud ≥ 0.30 con ≥ 3 términos distintivos compartidos, o ≥ 0.26 con ≥ 4;
 *               se excluyen candidatos del mismo capítulo; máximo 10 por versículo fuente.
 *   Duplicados: cada par se guarda una sola vez (no A→B y B→A) y se omiten los pares que ya
 *               existen en la capa curada.
 *
 * Uso:  node gen_links.js nabre.json [salida.csv] [--curated-from NABRE-Explorer.html | --curated curated.csv]
 *   salida.csv: fb,fc,fv,tb,tc,tv,sim  (índices de libro 0–72 en el orden del conjunto de datos)
 * Determinista: misma entrada, misma salida. Snapshot del paper: commit 768abdb.
 */
const fs = require('fs');
const path = require('path');
const { R2 } = require(path.join(__dirname, 'clean_headings.js'));

const STOP = new Set(("a about above after again against all am an and any are as at be because been before being below between both but by can did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with you your yours yourself yourselves shall thee thou thy thine ye unto upon also may might must would could let one").split(' '));
const DEUT = new Set(['Tobit', 'Judith', '1Maccabees', '2Maccabees', 'Wisdom', 'Sirach', 'Baruch']);
const ESTHER_GREEK = new Set(['1:1', '3:13', '4:17', '8:12', '10:3']);
const isSource = (book, c, v) => DEUT.has(book)
  || (book === 'Daniel' && ((c === 3 && v >= 24 && v <= 90) || c >= 13))
  || (book === 'Esther' && ESTHER_GREEK.has(c + ':' + v));
const DFMAX = 2500, T1 = 0.30, N1 = 3, T2 = 0.26, N2 = 4, K = 10;

function generate(data, curatedPairs) {
  const V = [];
  data.forEach((b, bi) => b.chapters.forEach(c => c.verses.forEach(v => {
    const toks = (R2(v.text || '', b.book).text.toLowerCase().match(/[a-z]+/g) || []).filter(w => w.length > 1 && !STOP.has(w));
    V.push({ bi, c: c.chapter, v: v.verse, book: b.book, toks });
  })));
  const N = V.length, df = new Map();
  for (const x of V) for (const w of new Set(x.toks)) df.set(w, (df.get(w) || 0) + 1);
  const vec = V.map(x => {
    const tf = new Map(); for (const w of x.toks) if (df.get(w) <= DFMAX) tf.set(w, (tf.get(w) || 0) + 1);
    let n = 0; const m = new Map();
    for (const [w, c] of tf) { const val = (1 + Math.log(c)) * Math.log(N / df.get(w)); m.set(w, val); n += val * val; }
    n = Math.sqrt(n) || 1; for (const [w, val] of m) m.set(w, val / n); return m;
  });
  const inv = new Map();
  vec.forEach((m, i) => { for (const w of m.keys()) { if (!inv.has(w)) inv.set(w, []); inv.get(w).push(i); } });
  const out = [], seen = new Set(), id = x => `${x.bi},${x.c},${x.v}`;
  V.forEach((x, i) => {
    if (!isSource(x.book, x.c, x.v)) return;
    const acc = new Map(), shared = new Map();
    for (const [w, val] of vec[i]) for (const j of inv.get(w)) {
      if (j === i) continue; acc.set(j, (acc.get(j) || 0) + val * vec[j].get(w)); shared.set(j, (shared.get(j) || 0) + 1);
    }
    const cand = [];
    for (const [j, s] of acc) {
      const y = V[j]; if (y.bi === x.bi && y.c === x.c) continue;
      const n = shared.get(j);
      if ((s >= T1 && n >= N1) || (s >= T2 && n >= N2)) cand.push([j, s]);
    }
    cand.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    for (const [j, s] of cand.slice(0, K)) {
      const key = Math.min(i, j) + ':' + Math.max(i, j);
      if (seen.has(key)) continue;
      if (curatedPairs && (curatedPairs.has(id(x) + '>' + id(V[j])) || curatedPairs.has(id(V[j]) + '>' + id(x)))) continue;
      seen.add(key); out.push([x.bi, x.c, x.v, V[j].bi, V[j].c, V[j].v, Math.round(s * 1000) / 1000]);
    }
  });
  return out;
}
module.exports = { generate, isSource, STOP };

if (require.main === module) {
  const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--') && a.endsWith('.json'));
  if (!file) { console.log('Uso: node gen_links.js nabre.json [salida.csv] [--curated-from NABRE-Explorer.html | --curated curated.csv]'); process.exit(1); }
  const outFile = args.find(a => a.endsWith('.csv') && args[args.indexOf(a) - 1] !== '--curated');
  let curated = null; const ci = args.indexOf('--curated');
  if (ci >= 0) { curated = new Set(); fs.readFileSync(args[ci + 1], 'utf8').trim().split(/\r?\n/).slice(1).forEach(r => { const p = r.split(','); curated.add(`${p[0]},${p[1]},${p[2]}>${p[3]},${p[4]},${p[5]}`); }); }
  const hi = args.indexOf('--curated-from');
  if (hi >= 0) { // pares curados embebidos en el explorador
    const html = fs.readFileSync(args[hi + 1], 'utf8'), ri = html.indexOf('let REFS_CSV=');
    curated = new Set();
    JSON.parse(html.slice(ri + 13, html.indexOf('";', ri) + 1)).split(/\r?\n/).slice(1).forEach(r => {
      const p = r.split(','); if (p[7] === '0') curated.add(`${p[0]},${p[1]},${p[2]}>${p[3]},${p[4]},${p[5]}`);
    });
  }
  const edges = generate(JSON.parse(fs.readFileSync(file, 'utf8')), curated);
  console.log(`enlaces computados: ${edges.length.toLocaleString('en-US')}`);
  if (outFile) { fs.writeFileSync(outFile, 'fb,fc,fv,tb,tc,tv,sim\n' + edges.map(e => e.join(',')).join('\n') + '\n'); console.log('escrito: ' + outFile); }
}
