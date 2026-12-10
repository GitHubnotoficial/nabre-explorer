#!/usr/bin/env node
/* verify.js — NABRE Explorer v1.0.0 · verificación completa del depósito
 *
 * Comprueba, a partir del conjunto de datos público y del explorador distribuido:
 *   1. Estructura del snapshot (73 libros · 1,328 capítulos · 35,091 versículos).
 *   2. La tabla META del explorador = recuento con la regla R2, libro por libro (73/73).
 *   3. La familia de protocolos de conteo del paper (tabla 2).
 *   4. La capa computada embebida = salida de gen_links.js, arista por arista.
 *   5. La capa Haydock / Douay-Rheims embebida = salida de build_haydock.js (si haydock_links.csv está presente).
 *   6. El explorador no contiene texto bíblico.
 *
 * Uso: node verify.js nabre.json NABRE-Explorer.html
 */
const fs = require('fs');
const path = require('path');
const { R2 } = require(path.join(__dirname, 'clean_headings.js'));
const { generate } = require(path.join(__dirname, 'gen_links.js'));
const [, , dataFile, htmlFile] = process.argv;
if (!htmlFile) { console.log('Uso: node verify.js nabre.json NABRE-Explorer.html'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const html = fs.readFileSync(htmlFile, 'utf8');
const f = n => n.toLocaleString('en-US'), P = 7 ** 7;
const pct = n => `${f(n).padStart(9)}  Δ7^7 ${(n - P > 0 ? '+' : '') + f(n - P)}  (${(n / P * 100).toFixed(2)}%)`;
let fails = 0; const ok = (c, msg) => { console.log((c ? '  OK     ' : '  FALLO  ') + msg); if (!c) fails++; };

console.log('1. Snapshot');
const nCh = data.reduce((a, b) => a + b.chapters.length, 0), nV = data.reduce((a, b) => a + b.chapters.reduce((x, c) => x + c.verses.length, 0), 0);
ok(data.length === 73 && nCh === 1328 && nV === 35091, `${data.length} libros · ${f(nCh)} capítulos · ${f(nV)} versículos (esperado 73 · 1,328 · 35,091 = commit 768abdb)`);

console.log('2. META del explorador frente a la regla R2');
const meta = JSON.parse(html.match(/const META=(\{.*?\});/s)[1]).books;
let bad = 0, W = 0, WS = 0;
data.forEach((b, i) => {
  let w = 0, ws = 0; b.chapters.forEach(c => c.verses.forEach(v => { const t = R2(v.text || '', b.book).text; w += (t.match(/[A-Za-z]+/g) || []).length; ws += t.split(/\s+/).filter(x => /[A-Za-z]/.test(x)).length; }));
  W += w; WS += ws; if (w !== meta[i].words || ws !== meta[i].wordsWS) bad++;
});
ok(bad === 0, `${73 - bad}/73 libros exactos · palabras ${f(W)} · por espacios ${f(WS)}`);

console.log('3. Familia de protocolos (tabla 2)');
let rawL = 0, rawWS = 0, L = 0, LS = 0, WSc = 0, ALL = 0;
data.forEach(b => b.chapters.forEach(c => c.verses.forEach(v => {
  const raw = v.text || '', t = R2(raw, b.book).text, toks = t.split(/\s+/).filter(Boolean);
  rawL += (raw.match(/[A-Za-z]+/g) || []).length; rawWS += raw.split(/\s+/).filter(x => /[A-Za-z]/.test(x)).length;
  const l = (t.match(/[A-Za-z]+/g) || []).length; L += l; LS += l + toks.filter(x => !/[A-Za-z]/.test(x)).length;
  WSc += toks.filter(x => /[A-Za-z]/.test(x)).length; ALL += toks.length;
})));
console.log('     crudo, secuencias de letras      ' + pct(rawL));
console.log('     crudo, tokens con letra          ' + pct(rawWS));
console.log('     R2, letras + signos sueltos      ' + pct(LS));
console.log('     R2, secuencias de letras (*)     ' + pct(L));
console.log('     R2, todos los tokens             ' + pct(ALL));
console.log('     R2, tokens con letra             ' + pct(WSc));
console.log('     (*) conteo de texto bíblico que defiende el paper');

console.log('4. Capa computada frente a gen_links.js');
const ri = html.indexOf('let REFS_CSV='); const rows = JSON.parse(html.slice(ri + 13, html.indexOf('";', ri) + 1)).split(/\r?\n/).filter(Boolean).slice(1).map(r => r.split(','));
const cur = rows.filter(r => r[7] === '0'), emb = rows.filter(r => r[7] === '1');
const curated = new Set(cur.map(r => `${r[0]},${r[1]},${r[2]}>${r[3]},${r[4]},${r[5]}`));
const gen = generate(data, curated);
const key = e => e.slice(0, 6).join(','), embMap = new Map(emb.map(r => [key(r), (+r[8]).toFixed(3)]));
let same = gen.length === emb.length; for (const e of gen) if (embMap.get(key(e)) !== (+e[6]).toFixed(3)) { same = false; break; }
ok(same, `${f(gen.length)} aristas generadas · ${f(emb.length)} embebidas · idénticas (pares y similitudes)`);
const cf = path.join(__dirname, 'curated_links.csv');
if (fs.existsSync(cf)) { const cs = new Set(fs.readFileSync(cf, 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.split(',').slice(0, 7).join(','))); const es = new Set(cur.map(r => r.slice(0, 7).join(','))); let k = 0; for (const x of es) if (cs.has(x)) k++;
  ok(k === cs.size && k === es.size, `capa curada embebida = curated_links.csv (build_curated.js): ${f(k)} de ${f(cs.size)} pares con los mismos votos`); }
const hay = rows.filter(r => r[7] === '2'), hf = path.join(__dirname, 'haydock_links.csv');
if (fs.existsSync(hf)) {
  console.log('5. Capa Haydock / Douay-Rheims frente a build_haydock.js');
  const tmp = path.join(require('os').tmpdir(), 'nabre_haydock_check.csv');
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'build_haydock.js'), dataFile, tmp]);
  const norm = t => t.trim().split(/\r?\n/).slice(1).map(r => r.split(',').slice(0, 7).join(',')).sort().join('\n');
  const regen = norm(fs.readFileSync(tmp, 'utf8')), file = norm(fs.readFileSync(hf, 'utf8')), embd = hay.map(r => r.slice(0, 7).join(',')).sort().join('\n');
  ok(regen === file && file === embd, `haydock_links.csv = build_haydock.js = explorador: ${f(hay.length)} pares`);
  const rf = path.join(__dirname, 'La-red-de-la-Biblia.html');
  if (fs.existsSync(rf)) { const rh = fs.readFileSync(rf, 'utf8'), ci = rh.indexOf('const B64="'), buf = Buffer.from(rh.slice(ci + 11, rh.indexOf('";', ci)), 'base64');
    const off = []; let o = 0; data.forEach((b, i) => { off[i] = b.chapters.map(c => { const s = o; o += c.verses.length; return s; }); });
    const g = []; for (let i = 0; i < buf.length; i += 8) if (buf[i + 6] === 2) g.push(buf.readUInt16LE(i) + ',' + buf.readUInt16LE(i + 2) + ',' + buf.readUInt16LE(i + 4));
    const want = fs.readFileSync(hf, 'utf8').trim().split(/\r?\n/).slice(1).map(r => { const p = r.split(',').map(Number); return (off[p[0]][p[1] - 1] + p[2] - 1) + ',' + (off[p[3]][p[4] - 1] + p[5] - 1) + ',' + p[6]; });
    ok(g.sort().join('|') === want.sort().join('|'), `vista GPU (La-red-de-la-Biblia.html) = haydock_links.csv: ${f(g.length)} pares`); }
}
ok(true, `red total: ${f(cur.length)} curadas + ${f(hay.length)} Haydock/Douay + ${f(emb.length)} computadas = ${f(cur.length + hay.length + emb.length)}`);

console.log('6. Derechos');
const probes = ['In the beginning, when God created', 'This book tells the story of Tobit', 'the man became a living being', 'Blessed is the man who does not walk'];
ok(!probes.some(p => html.includes(p)), 'el explorador no contiene texto bíblico');

console.log(fails ? `\n${fails} comprobación(es) fallida(s).` : '\nTodo verificado.');
process.exit(fails ? 1 : 0);
