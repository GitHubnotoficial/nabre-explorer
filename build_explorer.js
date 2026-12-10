#!/usr/bin/env node
/* build_explorer.js — NABRE Explorer v1.0.0 · construye el explorador distribuible
 *
 * Toma la plantilla del explorador (HTML sin texto bíblico), el conjunto de datos y la capa
 * computada, y escribe el HTML final:
 *   1. Recalcula la tabla META por libro (palabras, palabras por espacios, vocabulario) con la
 *      regla R2 de clean_headings.js, de modo que todas las cifras del explorador sean texto bíblico puro.
 *   2. Sustituye la capa computada embebida por la salida de gen_links.js.
 *   3. Inserta la regla R2 en el navegador y un cargador que acepta nabre.json desde el mismo
 *      servidor o desde un selector de archivo (sin servidor).
 *   4. Verifica que el resultado no contenga texto bíblico.
 *
 *   Con --curated curated_links.csv sustituye también la capa curada (salida de build_curated.js).
 *
 *   Con --haydock haydock_links.csv añade la capa católica humana (salida de build_haydock.js): src = 2 y, en la
 *   columna de votos, la máscara de fuentes (1 margen de Haydock, 2 notas de Haydock, 4 margen de la Douay-Rheims).
 *
 * Uso: node build_explorer.js plantilla.html nabre.json computed.csv salida.html [--curated curated_links.csv] [--haydock haydock_links.csv]
 */
const fs = require('fs');
const path = require('path');
const { R2 } = require(path.join(__dirname, 'clean_headings.js'));
const ARGV = process.argv.slice(2), CI = ARGV.indexOf('--curated'), curFile = CI >= 0 ? ARGV[CI + 1] : null; if (CI >= 0) ARGV.splice(CI, 2);
const HI = ARGV.indexOf('--haydock'), hayFile = HI >= 0 ? ARGV[HI + 1] : null; if (HI >= 0) ARGV.splice(HI, 2);
const [tplFile, dataFile, compFile, outFile] = ARGV;
if (!outFile) { console.log('Uso: node build_explorer.js plantilla.html nabre.json computed.csv salida.html'); process.exit(1); }
let html = fs.readFileSync(tplFile, 'utf8');
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const must = (cond, msg) => { if (!cond) { console.error('ERROR: ' + msg); process.exit(1); } };

// ---- 1. META con texto puro (R2)
const mm = html.match(/const META=(\{.*?\});/s); must(mm, 'no se encontró META');
const meta = JSON.parse(mm[1]); must(meta.books.length === data.length, 'META y el conjunto de datos no tienen los mismos libros');
data.forEach((b, i) => {
  let w = 0, ws = 0; const uniq = new Set();
  b.chapters.forEach(c => c.verses.forEach(v => {
    const t = R2(v.text || '', b.book).text; const L = t.match(/[A-Za-z]+/g) || [];
    w += L.length; ws += t.split(/\s+/).filter(x => /[A-Za-z]/.test(x)).length; L.forEach(x => uniq.add(x.toLowerCase()));
  }));
  Object.assign(meta.books[i], { words: w, wordsWS: ws, uniq: uniq.size });
});
html = html.replace(mm[0], () => 'const META=' + JSON.stringify(meta) + ';');

// ---- 2. Capa computada
const ri = html.indexOf('let REFS_CSV='); must(ri >= 0, 'no se encontró REFS_CSV');
const re = html.indexOf('";', ri) + 1;
const rows = JSON.parse(html.slice(ri + 13, re)).split(/\r?\n/).filter(Boolean);
const header = rows[0]; let curated = rows.slice(1).filter(r => r.split(',')[7] === '0'); let hay = rows.slice(1).filter(r => r.split(',')[7] === '2');
if (hayFile) hay = fs.readFileSync(hayFile, 'utf8').trim().split(/\r?\n/).slice(1).map(r => { const p = r.split(','); return `${p[0]},${p[1]},${p[2]},${p[3]},${p[4]},${p[5]},${p[6]},2,`; });
if (curFile) curated = fs.readFileSync(curFile, 'utf8').trim().split(/\r?\n/).slice(1).map(r => { const p = r.split(','); return `${p[0]},${p[1]},${p[2]},${p[3]},${p[4]},${p[5]},${p[6]},0,`; });
const comp = fs.readFileSync(compFile, 'utf8').trim().split(/\r?\n/).slice(1).map(r => { const p = r.split(','); return `${p[0]},${p[1]},${p[2]},${p[3]},${p[4]},${p[5]},,1,${(+p[6]).toFixed(3)}`; });
const csv = [header, ...curated, ...hay, ...comp].join('\r\n') + '\r\n';
html = html.slice(0, ri) + 'let REFS_CSV=' + JSON.stringify(csv) + html.slice(re);

// ---- 3a. Regla R2 en el navegador
const src = fs.readFileSync(path.join(__dirname, 'clean_headings.js'), 'utf8');
const core = src.slice(src.indexOf('const LOWER='), src.indexOf('module.exports'));
let cvStart = html.indexOf('// cleanVerse'); if (cvStart < 0) cvStart = html.indexOf('// Regla R2 (clean_headings.js)'); const cvEnd = html.indexOf('let REFS_CSV=');
must(cvStart > 0 && cvEnd > cvStart, 'no se encontró cleanVerse');
html = html.slice(0, cvStart) + '// Regla R2 (clean_headings.js): quita los encabezados editoriales; conserva el texto bíblico.\n'
  + core + 'function cleanVerse(t,book){return R2(t,book).text;}\n' + html.slice(cvEnd);

// ---- 3b. Cargador: mismo servidor o selector de archivo
const L0 = html.indexOf('// ===== RELEASE LOADER'), L1 = html.indexOf('// ===== fin RELEASE LOADER =====');
must(L0 > 0 && L1 > L0, 'no se encontró el cargador');
const loader = `// ===== RELEASE LOADER (el texto NABRE no se distribuye; © CCD) =====
  if(VERSES.length===0){
    step("Loading nabre.json…",8);await tick();
    let raw=null;
    try{const res=await fetch("nabre.json");if(res.ok)raw=await res.json();}catch(e){raw=null;}
    if(!raw)raw=await pickDataset(ost);
    for(let bi=0;bi<raw.length;bi++){for(const chp of raw[bi].chapters){for(const v of chp.verses){
      VERSES.push([bi,chp.chapter,v.verse,cleanVerse(String(v.text||""),raw[bi].book)]);}}}
    if(raw.length!==73||VERSES.length!==35091){const w=document.createElement("div");w.className="snapwarn";
      w.textContent="Note: this nabre.json has "+raw.length+" books and "+VERSES.length.toLocaleString("en-US")+" verses. The published figures use the pinned snapshot (commit 768abdb: 73 books, 35,091 verses); counts may differ.";
      document.body.prepend(w);}
  }
  `;
html = html.slice(0, L0) + loader + html.slice(L1);
const picker = `
function pickDataset(ost){return new Promise(resolve=>{
  const box=document.createElement("div");box.className="pick";
  box.innerHTML='<p>The NABRE text is © Confraternity of Christian Doctrine and is <b>not</b> included in this file.</p>'
   +'<p>Download <code>generated_data/nabre.json</code> from the public <a href="https://github.com/nirmalben/bible-nabre-json-dataset/tree/768abdb" target="_blank" rel="noopener">bible-nabre-json-dataset</a> (commit 768abdb), then choose it here. It is read locally and never uploaded.</p>'
   +'<label class="pickbtn">Choose nabre.json<input type="file" accept=".json,application/json" hidden></label>';
  document.getElementById("overlay").appendChild(box);
  ost.textContent="Waiting for nabre.json…";
  box.querySelector("input").addEventListener("change",e=>{const f=e.target.files[0];if(!f)return;
    const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);if(!Array.isArray(j)||!j[0]||!j[0].chapters)throw 0;box.remove();resolve(j);}
      catch(err){ost.textContent="That file is not a valid nabre.json — please choose generated_data/nabre.json.";}};r.readAsText(f);});
});}
`;
if (!html.includes('function pickDataset(')) html = html.replace('async function init(){', picker + 'async function init(){');
if (!html.includes('.pickbtn{')) html = html.replace('#overlay .pb>div{', '#overlay .pick{max-width:560px;text-align:center;line-height:1.5;color:var(--tx)}#overlay .pick a{color:var(--gold)}#overlay .pickbtn{display:inline-block;margin-top:6px;padding:10px 18px;border-radius:8px;background:var(--gold);color:#111;font-weight:700;cursor:pointer}.snapwarn{background:#5a3b12;color:#ffe2a8;padding:8px 22px;font-size:13px}#overlay .pb>div{');

// ---- 3c. Textos (versión, método, definiciones)
const nComp = comp.length, fmt = n => n.toLocaleString('en-US');
const rep = (a, b) => { if (html.includes(b)) return; must(html.includes(a), 'texto no encontrado: ' + a.slice(0, 60)); html = html.replace(a, b); };
rep('<h1>NABRE Explorer <span class="ct">· complete 73-book Catholic canon</span></h1>', '<h1>NABRE Explorer <span class="ct">· complete 73-book Catholic canon · v1.0.0</span></h1>');
rep('[fmt(nComp),"computed refs (7 DC books)"]', '[fmt(nComp),"computed refs (deuterocanon)"]');
rep('plus</b> newly computed references for the 7 deuterocanonical books that dataset lacks (Tobit, Judith, 1–2 Maccabees, Wisdom, Sirach, Baruch).',
  'plus</b> newly computed references for the deuterocanon that dataset lacks: the 7 books (Tobit, Judith, 1–2 Maccabees, Wisdom, Sirach, Baruch) and the Greek additions to Esther and Daniel.');
const howStart = html.indexOf('<div class="card"><h3>How the computed references were made</h3>');
const howEnd = html.indexOf('</div>', howStart) + 6; must(howStart > 0, 'no se encontró la sección del método');
html = html.slice(0, howStart) + `<div class="card"><h3>How the computed references were made</h3>
    <p>Generated by the published script <code>gen_links.js</code> (deterministic): every deuterocanonical verse (the 7 books plus the Greek additions to Esther and Daniel) is compared with all 35,091 verses by TF-IDF cosine similarity — heading-free text (rule R2), stop words removed, tf = 1 + ln(count), idf = ln(N/df), vocabulary limited to terms found in ≤ 2,500 verses. A link is kept when similarity ≥ 0.30 with ≥ 3 shared terms (or ≥ 0.26 with ≥ 4), excluding the same chapter, at most 10 per verse; each pair is stored once and pairs already in the curated set are skipped — ${fmt(nComp)} links. They are labelled <span class="badge b-c">computed</span> with their similarity score; treat them as text echoes (shared vocabulary), not as scholarly confirmations.</p></div>` + html.slice(howEnd);
rep('<li><b>Verse text</b> is the NABRE text with embedded chapter/section/psalm headings removed; psalm titles that the NABRE numbers as verses are kept.</li>',
  '<li><b>Verse text</b> is the NABRE text with every embedded editorial heading removed (part, chapter, psalm, strophe and section titles — rule R2, <code>clean_headings.js</code>); psalm superscriptions that the NABRE numbers as verses are kept. All word figures in this tool are pure Bible text.</li>');
if (!html.includes('remapped onto NABRE (Hebrew) versification')) rep('344,800 entries covering the 66 shared books), remapped onto NABRE versification,', '344,799 references covering the 66 shared books; file dated 2026-10-12), remapped onto NABRE versification by <code>legacy/prepare.cs</code>,');
if (!html.includes('1,129 of 344,799')) rep('2,963 of 344,800 references (0.9%) still pointed outside the NABRE verse ranges and were dropped.', '2,963 of 344,799 references (0.9%) still pointed outside the NABRE verse ranges and were dropped.');

const rep2 = (a, b) => { if (html.includes(a)) html = html.replace(a, b); };
rep2('remapped onto NABRE versification by <code>legacy/prepare.cs</code>,', 'remapped onto NABRE (Hebrew) versification with the complete English→Hebrew verse mapping of the Copenhagen Alliance (<code>build_curated.js</code>; an earlier internal build had converted only Psalms, Malachi, Joel and Daniel),');
rep2('2,963 of 344,799 references (0.9%) still pointed outside the NABRE verse ranges and were dropped.', '1,129 of 344,799 references (0.3%) still pointed outside the NABRE verse ranges and were dropped.');

// ---- 3d. Capa Haydock / Douay-Rheims (src = 2) en la interfaz
const nHay = hay.length;
const all2 = (a, b) => { if (html.includes(b)) return; must(html.includes(a), 'texto no encontrado: ' + a.slice(0, 60)); html = html.split(a).join(b); };
rep('.b-c{background:#16323a;color:var(--teal);border:1px solid #2a5b66}', '.b-c{background:#16323a;color:var(--teal);border:1px solid #2a5b66}\n.b-h{background:#2c1f3a;color:#c9a7f0;border:1px solid #574273}');
rep('<label class="ck"><input type="checkbox" id="x-comp" checked> computed (deuterocanon)</label>',
  '<label class="ck"><input type="checkbox" id="x-comp" checked> computed (deuterocanon)</label>\n      <label class="ck"><input type="checkbox" id="x-hay" checked> Haydock / Douay-Rheims</label>');
rep('let visCur=true,visComp=true,visMinVotes=6;', 'let visCur=true,visComp=true,visHay=true,visMinVotes=6;');
rep('  visComp=document.getElementById("x-comp").checked;\n', '  visComp=document.getElementById("x-comp").checked;\n  visHay=document.getElementById("x-hay").checked;\n');
all2('const ok=R_SR[r]===1?visComp:(visCur&&R_VT[r]>=visMinVotes);', 'const ok=R_SR[r]===1?visComp:R_SR[r]===2?visHay:(visCur&&R_VT[r]>=visMinVotes);');
rep('["x-cur","x-comp"].forEach(id=>', '["x-cur","x-comp","x-hay"].forEach(id=>');
rep('c.globalAlpha=R_SR[r]===1?0.6:0.05;', 'c.globalAlpha=R_SR[r]===1?0.6:R_SR[r]===2?0.12:0.05;');
rep(`const badge=R_SR[x.r]===1?'<span class="badge b-c">computed · '+R_SM[x.r].toFixed(2)+'</span>':'<span class="badge b-d">'+R_VT[x.r]+' votes</span>';`,
  `const badge=R_SR[x.r]===1?'<span class="badge b-c">computed · '+R_SM[x.r].toFixed(2)+'</span>':R_SR[x.r]===2?'<span class="badge b-h">'+[R_VT[x.r]&1?'Haydock margin':'',R_VT[x.r]&2?'Haydock notes':'',R_VT[x.r]&4?'Douay-Rheims margin':''].filter(Boolean).join(' · ')+'</span>':'<span class="badge b-d">'+R_VT[x.r]+' votes</span>';`);
rep('let nComp=0;for(let r=0;r<R_FROM.length;r++)if(R_SR[r]===1)nComp++;', 'let nComp=0,nHay=0;for(let r=0;r<R_FROM.length;r++){if(R_SR[r]===1)nComp++;else if(R_SR[r]===2)nHay++;}');
rep('[fmt(nComp),"computed refs (deuterocanon)"]', '[fmt(nComp),"computed refs (deuterocanon)"],[fmt(nHay),"Haydock / Douay-Rheims refs"]');
rep('and the Greek additions to Esther and Daniel.</li>',
  `and the Greek additions to Esther and Daniel.</li>
      <li><b>Haydock / Douay-Rheims references</b> — ${fmt(nHay)} verse pairs from the marginal references and commentary citations of Haydock's Catholic Bible (1811–1814) and the margins of the original Douay-Rheims (1582, 1609–1610), via Catholic Cross References (public domain), converted from Vulgate to NABRE numbering with the Copenhagen Alliance mapping (<code>build_haydock.js</code>). Chapter-only references and references touching Tobit, Judith, Sirach or Esther (whose Vulgate verse numbers cannot be converted by number) are left out. Labelled <span class="badge b-h">Haydock / Douay-Rheims</span>; a pair may also appear in the OpenBible set.</li>`);
{ let a = html.indexOf('<div class="card"><h3>Verse-numbering remaps applied to the curated set</h3>'); if (a < 0) a = html.indexOf('<div class="card"><h3>Verse numbering</h3>');
  if (a >= 0) { const b = html.indexOf('</ul></div>', a) + 11;
    html = html.slice(0, a) + `<div class="card"><h3>Verse numbering</h3>
    <ul>
      <li><b>OpenBible set</b> — English → NABRE (Hebrew) numbering with the complete Copenhagen Alliance mapping (<code>eng.json</code>), plus Daniel 3:24 ff. → 3:91 ff. for the Greek additions; e.g. Genesis 31:55 → 32:1, Psalm 51:1 → 51:3, Malachi 4:1 → 3:19.</li>
      <li><b>Haydock / Douay-Rheims set</b> — Vulgate → NABRE numbering with the Copenhagen Alliance mapping (<code>vul.json</code>); e.g. Vulgate Psalm 50 → Psalm 51, 3 Kings 4:21 → 1 Kings 5:1. Daniel 3, 13–14 and Baruch 6 keep the Vulgate numbering, as the NABRE does.</li>
      <li>1,129 of 344,799 OpenBible references (0.3%) still pointed outside the NABRE verse ranges and were dropped.</li>
      <li>The mappings are CC BY-SA 4.0, so both converted layers are released under CC BY-SA 4.0; the computed links and statistics are CC-BY 4.0 (see <code>LICENSE-DATA.md</code>).</li>
    </ul></div>` + html.slice(b); } }

// ---- 4. Verificaciones
const probes = ['In the beginning, when God created', 'This book tells the story of Tobit', 'the man became a living being', 'Blessed is the man who does not walk'];
must(!probes.some(p => html.includes(p)), 'el HTML contiene texto bíblico');
fs.writeFileSync(outFile, html);
const W = meta.books.reduce((a, b) => a + b.words, 0), WS = meta.books.reduce((a, b) => a + b.wordsWS, 0);
console.log(`explorador escrito: ${outFile} (${fmt(html.length)} bytes)`);
console.log(`META: 73 libros · palabras ${fmt(W)} · por espacios ${fmt(WS)}`);
console.log(`red: ${fmt(curated.length)} curadas + ${fmt(hay.length)} Haydock/Douay + ${fmt(nComp)} computadas = ${fmt(curated.length + hay.length + nComp)}`);
console.log('texto bíblico en el HTML: ninguno (OK)');
