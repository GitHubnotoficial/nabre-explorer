#!/usr/bin/env node
/* evaluar_haydock.js — evaluates the computed layer against the exactly mapped Haydock / Douay-Rheims layer.
 *
 * The gold standard is haydock_links.csv (build_haydock.js): only references converted verse by verse. An earlier,
 * unpublished evaluation approximated Tobit, Judith, Sirach and Esther and counted a match when the chapters agreed
 * and the verse was within ±1 on one side only; it was replaced by this one. So the evaluation is restricted
 * to computed links whose deuterocanonical source lies in books the Vulgate numbering can be converted for:
 * 1–2 Maccabees, Wisdom, Baruch and the Greek parts of Daniel. Tobit, Judith, Sirach and Esther are not evaluated.
 *   precision: share of those computed links that Haydock / Douay-Rheims also gives (exact verse; and ±1 verse);
 *   recall:    share of the gold pairs found by the computed layer (exact verse);
 *   chance:    the same links with random targets (5 draws, seed 7).
 * Usage: node tools/evaluar_haydock.js nabre.json haydock_links.csv computed_links.csv
 *   (if curated_links.csv sits next to computed_links.csv, recall is also given on the gold pairs it lacks)
 */
const fs = require('fs'), path = require('path');
const { isSource } = require(path.join(__dirname, '..', 'gen_links.js'));
const [, , dataF, goldF, compF] = process.argv;
if (!compF) { console.log('Usage: node tools/evaluar_haydock.js nabre.json haydock_links.csv computed_links.csv'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(dataF, 'utf8')); const names = data.map(b => b.book);
const NOT = new Set(['Tobit', 'Judith', 'Sirach', 'Esther']);
const src = (b, c, v) => isSource(names[b], c, v) && !NOT.has(names[b]);
const touches = e => src(e[0], e[1], e[2]) || src(e[3], e[4], e[5]);
const read = f => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.split(',').map(Number));
const gold = read(goldF).filter(touches), E = read(compF).filter(touches);
const key = (a, b) => a.join(',') + '>' + b.join(',');
const G = new Set(); for (const g of gold) { G.add(key(g.slice(0, 3), g.slice(3, 6))); G.add(key(g.slice(3, 6), g.slice(0, 3))); }
const hit = (e, tol) => { for (let d = -tol; d <= tol; d++) for (let d2 = -tol; d2 <= tol; d2++) if (G.has(key([e[0], e[1], e[2] + d], [e[3], e[4], e[5] + d2]))) return true; return false; };
const all = []; data.forEach((b, bi) => b.chapters.forEach(c => c.verses.forEach(v => all.push([bi, c.chapter, v.verse]))));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const p = (k, n) => `${k} (${(k / n * 100).toFixed(1)}%)`;
const ex = E.filter(e => hit(e, 0)).length, near = E.filter(e => hit(e, 1)).length;
let r0 = 0, r1 = 0; for (let t = 0; t < 5; t++) for (const e of E) { const s = src(e[0], e[1], e[2]) ? e.slice(0, 3) : e.slice(3, 6); const R = [...s, ...all[Math.floor(rnd() * all.length)]]; if (hit(R, 0)) r0++; if (hit(R, 1)) r1++; }
const Ek = new Set(E.map(e => key(e.slice(0, 3), e.slice(3, 6))));
const rec = gold.filter(g => Ek.has(key(g.slice(0, 3), g.slice(3, 6))) || Ek.has(key(g.slice(3, 6), g.slice(0, 3)))).length;
console.log(`evaluable computed links (1–2 Maccabees, Wisdom, Baruch, Greek Daniel): ${E.length}`);
console.log(`gold pairs (Haydock / Douay-Rheims, exact mapping) touching those verses: ${gold.length}`);
console.log(`precision, exact verse: ${p(ex, E.length)} · ±1 verse: ${p(near, E.length)}`);
console.log(`random targets (5 draws, seed 7): exact ${(r0 / 5 / E.length * 100).toFixed(2)}% · ±1 ${(r1 / 5 / E.length * 100).toFixed(2)}% (${r0} and ${r1} of ${5 * E.length} random links)`);
const GC = new Set(); for (const g of gold) { GC.add(g[0] + ',' + g[1] + '>' + g[3] + ',' + g[4]); GC.add(g[3] + ',' + g[4] + '>' + g[0] + ',' + g[1]); }
const chap = e => GC.has(e[0] + ',' + e[1] + '>' + e[3] + ',' + e[4]); seed = 7; let rc = 0;
for (let t = 0; t < 5; t++) for (const e of E) { const s = src(e[0], e[1], e[2]) ? e.slice(0, 3) : e.slice(3, 6); if (chap([...s, ...all[Math.floor(rnd() * all.length)]])) rc++; }
console.log(`precision, same chapter pair: ${p(E.filter(chap).length, E.length)} · random targets ${(rc / 5 / E.length * 100).toFixed(2)}%`);
console.log(`recall, exact verse: ${p(rec, gold.length)}`);
const cf = path.join(path.dirname(compF), 'curated_links.csv');
if (fs.existsSync(cf)) { const C = new Set(read(cf).map(r => key(r.slice(0, 3), r.slice(3, 6)))); const g2 = gold.filter(g => !C.has(key(g.slice(0, 3), g.slice(3, 6))));
  const r2 = g2.filter(g => Ek.has(key(g.slice(0, 3), g.slice(3, 6))) || Ek.has(key(g.slice(3, 6), g.slice(0, 3)))).length;
  console.log(`recall on gold pairs not already in the curated layer (the computed layer skips those by design): ${p(r2, g2.length)}`); }
// The paper's original 7-pair test (deuterocanonical passages with a well-known New Testament echo), ±1 verse
const P7 = [[[26, 2, 18], [46, 27, 43]], [[26, 7, 26], [64, 1, 3]], [[27, 29, 11], [46, 6, 19]], [[20, 7, 14], [64, 11, 35]], [[19, 4, 59], [49, 10, 22]], [[16, 12, 15], [72, 8, 2]], [[16, 12, 12], [72, 8, 3]]];
const AllE = read(compF), m1 = (e, a, b) => e[0] === a[0] && e[1] === a[1] && Math.abs(e[2] - a[2]) <= 1 && e[3] === b[0] && e[4] === b[1] && Math.abs(e[5] - b[2]) <= 1;
console.log(`7-pair test (all computed links, ±1 verse): ${P7.filter(([a, b]) => AllE.some(e => m1(e, a, b) || m1(e, b, a))).length}/7`);
