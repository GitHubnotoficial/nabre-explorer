#!/usr/bin/env node
/* add_haydock_red.js — adds the Haydock / Douay-Rheims layer (haydock_links.csv) to the GPU view La-red-de-la-Biblia.html.
 * Idempotent: removes any earlier Haydock records (src = 2) and re-inserts them from the CSV.
 * Record layout of B64 (8 bytes each): u16 verse a, u16 verse b (a < b, 0-based global index), u16 votes, u8 src, u8 0.
 * Order: computed (src 1, nComp) · Haydock / Douay-Rheims (src 2, nHay; votes = stream mask) · curated (src 0, by votes desc).
 * Usage: node tools/add_haydock_red.js La-red-de-la-Biblia.html haydock_links.csv
 */
const fs = require('fs');
const [, , htmlF, csvF] = process.argv;
if (!csvF) { console.log('Usage: node tools/add_haydock_red.js La-red-de-la-Biblia.html haydock_links.csv'); process.exit(1); }
let html = fs.readFileSync(htmlF, 'utf8');
const must = (c, m) => { if (!c) { console.error('ERROR: ' + m); process.exit(1); } };
const rep = (a, b) => { if (html.includes(b)) return; const n = html.split(a).length - 1; must(n === 1, `text found ${n}× (expected 1): ` + a.slice(0, 70)); html = html.replace(a, () => b); };

// ---- data
const bi = html.indexOf('const BK='), be = html.indexOf(';\n', bi); const BK = JSON.parse(html.slice(bi + 9, be));
const ci = html.indexOf('const B64="'), ce = html.indexOf('";', ci); const old = Buffer.from(html.slice(ci + 11, ce), 'base64');
const R = []; for (let i = 0; i < old.length; i += 8) R.push(old.subarray(i, i + 8));
const comp = R.filter(r => r[6] === 1), cur = R.filter(r => r[6] === 0);
must(comp.length === BK.nComp && cur.length === BK.nCur && comp.length + cur.length + R.filter(r => r[6] === 2).length === R.length, 'unexpected record layout');
const chOff = BK.books.map(b => { let o = b.o; return b.ch.map(n => { const s = o; o += n; return s; }); });
const hay = fs.readFileSync(csvF, 'utf8').trim().split(/\r?\n/).slice(1).map(l => { const p = l.split(',').map(Number);
  const a = chOff[p[0]][p[1] - 1] + p[2] - 1, b = chOff[p[3]][p[4] - 1] + p[5] - 1; must(a < b, 'pair order'); const r = Buffer.alloc(8);
  r.writeUInt16LE(a, 0); r.writeUInt16LE(b, 2); r.writeUInt16LE(p[6], 4); r.writeUInt8(2, 6); return r; });
html = html.slice(0, ci + 11) + Buffer.concat([...comp, ...hay, ...cur]).toString('base64') + html.slice(ce);
BK.nHay = hay.length; BK.total = comp.length + hay.length + cur.length;
html = html.slice(0, bi + 9) + JSON.stringify(BK) + html.slice(be);

// ---- code
const es = n => n.toLocaleString('de-DE');
rep('uniform float uN,uT,uGrow,uSeg,uAlpha,uHM;', 'uniform float uN,uT,uGrow,uSeg,uAlpha,uHM,uHay;');
rep('void main(){float u=float(gl_VertexID)/uSeg*uGrow;', 'void main(){if(aS>1.5&&uHay<.5){gl_Position=vec4(2.,2.,2.,1.);vC=vec4(0.);return;}float u=float(gl_VertexID)/uSeg*uGrow;');
rep('vec3 col=aS>.5?vec3(.33,.88,.78):', 'vec3 col=aS>1.5?vec3(.62,.9,.35):aS>.5?vec3(.33,.88,.78):');
rep('float w=aS>.5?.85:', 'float w=aS>1.5?.6:aS>.5?.85:');
rep('gl.uniform1f(P.U.uHM,hm);', 'gl.uniform1f(P.U.uHM,hm);gl.uniform1f(P.U.uHay,st.hay?1:0);');
rep('const N=BK.N,NC=BK.nComp,books=BK.books;', 'const N=BK.N,NC=BK.nComp,NH=BK.nHay||0,books=BK.books;');
rep('function curCount(th){let lo=NC,hi=L;', 'function curCount(th){let lo=NC+NH,hi=L;');
rep('else hi=m}return lo-NC}', 'else hi=m}return lo-NC-NH}');
rep('vi:3,comp:true,', 'vi:3,comp:true,hay:true,');
rep('range=st.comp?{start:0,count:NC+k}:{start:NC,count:k};', 'range=st.comp?{start:0,count:NC+NH+k}:st.hay?{start:NC,count:NH+k}:{start:NC+NH,count:k};');
rep("$('shown').textContent=fmt(range.count);", "$('shown').textContent=fmt(range.count-(st.comp&&!st.hay?NH:0));");
rep('i<e;i++){const a=bookOf[u16[i*4]],b=bookOf[u16[i*4+1]];bc[a]++;', 'i<e;i++){if(!st.hay&&u8[i*8+6]===2)continue;const a=bookOf[u16[i*4]],b=bookOf[u16[i*4+1]];bc[a]++;');
rep('i<e;i++){const a=u16[i*4],b=u16[i*4+1];const ta=test(a)', 'i<e;i++){if(!st.hay&&u8[i*8+6]===2)continue;const a=u16[i*4],b=u16[i*4+1];const ta=test(a)');
rep('i<e;i++)if(m8[u16[i*4]]||m8[u16[i*4+1]])links++;', 'i<e;i++)if((st.hay||u8[i*8+6]!==2)&&(m8[u16[i*4]]||m8[u16[i*4+1]]))links++;');
rep("<span>${s?'computado':fmt(vo)+' votos'}</span>", "<span>${s===1?'computado':s===2?'Haydock / Douay-Rheims':fmt(vo)+' votos'}</span>");
rep('<label><input id="comp" type="checkbox" checked> Capa computada <b>2.831</b></label>',
  `<label><input id="comp" type="checkbox" checked> Capa computada <b>2.831</b></label>\n    <label><input id="hay" type="checkbox" checked> Haydock / Douay-Rheims <b>${es(hay.length)}</b></label>`);
rep("$('comp').addEventListener('change',e=>{st.comp=e.target.checked;setRange();info()});",
  "$('comp').addEventListener('change',e=>{st.comp=e.target.checked;setRange();info()});\n$('hay').addEventListener('change',e=>{st.hay=e.target.checked;setRange();info()});");
rep('Turquesa: capa computada del deuterocanon.', 'Turquesa: capa computada del deuterocanon. Verde lima: referencias de Haydock y de la Douay-Rheims.');
if (!html.includes('Numeración inglesa y de la Vulgata')) rep('Numeración inglesa convertida a la de la NABRE con los mapeos de Copenhagen Alliance (Apache 2.0).',
  'Referencias católicas: Biblia de Haydock (1811–1814) y Douay-Rheims (1582, 1609–1610), vía Catholic Cross References (dominio público). · Numeración inglesa y de la Vulgata convertida a la de la NABRE con los mapeos de Copenhagen Alliance (CC BY-SA 4.0); por eso las dos capas de referencias convertidas se publican bajo CC BY-SA 4.0.');
if (!html.includes('por eso las dos capas')) html = html.replace('con los mapeos de Copenhagen Alliance (CC BY-SA 4.0).</div>', 'con los mapeos de Copenhagen Alliance (CC BY-SA 4.0); por eso las dos capas de referencias convertidas se publican bajo CC BY-SA 4.0.</div>');
fs.writeFileSync(htmlF, html);
console.log(`GPU view: ${comp.length} computed + ${hay.length} Haydock / Douay-Rheims + ${cur.length} curated = ${BK.total}`);
