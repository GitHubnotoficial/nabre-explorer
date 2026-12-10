#!/usr/bin/env node
/* validate_haydock.js — checks that the Haydock / Douay-Rheims layer lands on the intended NABRE verses.
 *
 * Idea: two verses that really cross-reference each other tend to share vocabulary; a pair placed one verse off
 * shares about as much as a random pair. So, on the NABRE text (rule R2, same tokens as gen_links.js), compare
 * the mean Jaccard overlap of
 *   (a) the layer's pairs as mapped (offset 0),
 *   (b) the same pairs with one endpoint moved by −2, −1, +1, +2 verses inside its chapter,
 *   (c) random verse pairs (fixed seed 7),
 *   (d) the OpenBible curated pairs (reference level).
 * Per book: each endpoint lying in book B is shifted in turn, which tests B's numbering. If the numbering of B were
 * wrong by one verse, the peak would sit at −1 or +1 instead of 0.
 *
 * Usage: node tools/validate_haydock.js nabre.json haydock_links.csv [curated_links.csv]
 */
const fs = require('fs'), path = require('path');
const { R2 } = require(path.join(__dirname, '..', 'clean_headings.js'));
const [, , dataF, layF, curF] = process.argv;
if (!layF) { console.log('Usage: node tools/validate_haydock.js nabre.json haydock_links.csv [curated_links.csv]'); process.exit(1); }
const gl = fs.readFileSync(path.join(__dirname, '..', 'gen_links.js'), 'utf8');
const STOP = new Set(gl.match(/const STOP = new Set\(\("([^"]+)"\)/)[1].split(' '));
const data = JSON.parse(fs.readFileSync(dataF, 'utf8')); const names = data.map(b => b.book);
const T = data.map(b => b.chapters.map(c => c.verses.map(v => new Set((R2(v.text || '', b.book).text.toLowerCase().match(/[a-z]+/g) || []).filter(w => w.length > 1 && !STOP.has(w))))));
const set = (b, c, v) => { const C = T[b][c - 1]; return C && v >= 1 && v <= C.length ? C[v - 1] : null; };
const jac = (A, B) => { if (!A || !B || !A.size || !B.size) return null; let k = 0; for (const w of A) if (B.has(w)) k++; return k / (A.size + B.size - k); };
const read = f => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.split(',').map(Number));
const L = read(layF);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const OFF = [-2, -1, 0, 1, 2];

// (a)+(b) overall and per book
const all = Object.fromEntries(OFF.map(d => [d, []])), per = {};
for (const r of L) for (const side of [0, 1]) {
  const [b, c, v] = side ? r.slice(3, 6) : r.slice(0, 3), other = side ? set(r[0], r[1], r[2]) : set(r[3], r[4], r[5]);
  const row = OFF.map(d => jac(set(b, c, v + d), other)); if (row.some(x => x === null)) continue;  // same pairs at every offset
  per[b] = per[b] || Object.fromEntries(OFF.map(d => [d, []]));
  OFF.forEach((d, i) => { all[d].push(row[i]); per[b][d].push(row[i]); });
}
// (c) random pairs, seed 7
let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const flat = []; T.forEach((B, b) => B.forEach((C, c) => C.forEach((_, v) => flat.push([b, c + 1, v + 1]))));
const R = []; while (R.length < 20000) { const x = flat[Math.floor(rnd() * flat.length)], y = flat[Math.floor(rnd() * flat.length)]; const j = jac(set(...x), set(...y)); if (j !== null) R.push(j); }
const f3 = x => x.toFixed(3);
console.log(`pairs in layer: ${L.length.toLocaleString('en-US')} · endpoint tests: ${all[0].length.toLocaleString('en-US')}`);
console.log('mean Jaccard by offset   ' + OFF.map(d => `${d > 0 ? '+' : ''}${d}: ${f3(mean(all[d]))}`).join('   '));
console.log(`share of pairs with ≥1 shared word: offset 0 ${(all[0].filter(x => x > 0).length / all[0].length * 100).toFixed(1)}% · random ${(R.filter(x => x > 0).length / R.length * 100).toFixed(1)}%`);
console.log(`random pairs (seed 7, n=20,000): ${f3(mean(R))}`);
if (curF && fs.existsSync(curF)) { const C = read(curF).map(r => jac(set(r[0], r[1], r[2]), set(r[3], r[4], r[5]))).filter(x => x !== null); console.log(`OpenBible curated pairs: ${f3(mean(C))}`); }
console.log('\nper book (books with ≥ 30 endpoint tests; peak should be at offset 0):');
let off = 0, n = 0;
for (const b of Object.keys(per).map(Number).sort((a, c) => a - c)) { const P = per[b]; if (P[0].length < 30) continue; n++;
  const m = OFF.map(d => mean(P[d])), pk = OFF[m.indexOf(Math.max(...m))]; if (pk !== 0) off++;
  console.log(`  ${names[b].padEnd(16)} n=${String(P[0].length).padStart(5)}  ` + m.map(f3).join('  ') + (pk !== 0 ? `   <-- peak at ${pk > 0 ? '+' : ''}${pk}` : ''));
}
console.log(`\nbooks tested: ${n} · peak not at offset 0: ${off}`);
