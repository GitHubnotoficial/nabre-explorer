#!/usr/bin/env node
/* gen_links_v2.js — capa computada v2 (borrador de evaluación)
 * Igual que gen_links.js (TF-IDF coseno, misma puerta de admisión), con dos opciones:
 *   --sin-nombres : quita del índice los nombres propios (palabras que en el corpus aparecen con
 *                   mayúscula inicial en ≥ 90 % de sus apariciones que no abren frase).
 *   --raices      : reduce plurales y flexiones verbales simples (treasures→treasure, prayed→pray).
 * Uso: node gen_links_v2.js nabre.json salida.csv [--sin-nombres] [--raices]
 */
const fs=require('fs'),path=require('path');
const R=process.env.NABRE_REPO||path.join(__dirname,'..');
const { R2 } = require(path.join(R,'clean_headings.js'));
const { isSource, STOP } = require(path.join(R,'gen_links.js'));
const DFMAX=2500,T1=0.30,N1=3,T2=0.26,N2=4,K=10;
function stem(w){if(w.length<=4)return w;if(w.endsWith('ies'))return w.slice(0,-3)+'y';if(w.endsWith('sses'))return w.slice(0,-2);if(w.endsWith('es')&&/(sh|ch|x|z|ss)es$/.test(w))return w.slice(0,-2);
  if(w.endsWith('s')&&!w.endsWith('ss')&&!w.endsWith('us')&&!w.endsWith('is'))return w.slice(0,-1);if(w.endsWith('ied'))return w.slice(0,-3)+'y';if(w.endsWith('ed')&&w.length>5)return w.slice(0,-2).replace(/(.)\1$/,'$1');
  if(w.endsWith('ing')&&w.length>6)return w.slice(0,-3).replace(/(.)\1$/,'$1');return w}
function properNames(texts){const cap=new Map(),low=new Map();
  for(const t of texts){const re=/([.!?;:"“‘(]\s*)?\b([A-Za-z]+)/g;let m,first=true;while((m=re.exec(t))){const w=m[2],k=w.toLowerCase();if(first||m[1]){first=false;continue}first=false;
    if(/^[A-Z][a-z]/.test(w))cap.set(k,(cap.get(k)||0)+1);else if(/^[a-z]/.test(w))low.set(k,(low.get(k)||0)+1)}}
  const S=new Set();for(const[k,c]of cap){const l=low.get(k)||0;if(c/(c+l)>=0.9)S.add(k)}return S}
function generate(data,opt={}){const V=[],raw=[];
  data.forEach((b,bi)=>b.chapters.forEach(c=>c.verses.forEach(v=>{const t=R2(v.text||'',b.book).text;raw.push(t);V.push({bi,c:c.chapter,v:v.verse,book:b.book,t})})));
  const NAMES=opt.names?properNames(raw):new Set();
  for(const x of V){let toks=(x.t.toLowerCase().match(/[a-z]+/g)||[]).filter(w=>w.length>1&&!STOP.has(w)&&!NAMES.has(w));if(opt.stem)toks=toks.map(stem);x.toks=toks}
  const N=V.length,df=new Map();for(const x of V)for(const w of new Set(x.toks))df.set(w,(df.get(w)||0)+1);
  const vec=V.map(x=>{const tf=new Map();for(const w of x.toks)if(df.get(w)<=DFMAX)tf.set(w,(tf.get(w)||0)+1);let n=0;const m=new Map();
    for(const[w,c]of tf){const val=(1+Math.log(c))*Math.log(N/df.get(w));m.set(w,val);n+=val*val}n=Math.sqrt(n)||1;for(const[w,val]of m)m.set(w,val/n);return m});
  const inv=new Map();vec.forEach((m,i)=>{for(const w of m.keys()){if(!inv.has(w))inv.set(w,[]);inv.get(w).push(i)}});
  const out=[],seen=new Set();
  V.forEach((x,i)=>{if(!isSource(x.book,x.c,x.v))return;const acc=new Map(),sh=new Map();
    for(const[w,val]of vec[i])for(const j of inv.get(w)){if(j===i)continue;acc.set(j,(acc.get(j)||0)+val*vec[j].get(w));sh.set(j,(sh.get(j)||0)+1)}
    const cand=[];for(const[j,s]of acc){const y=V[j];if(y.bi===x.bi&&y.c===x.c)continue;const n=sh.get(j);if((s>=T1&&n>=N1)||(s>=T2&&n>=N2))cand.push([j,s])}
    cand.sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    for(const[j,s]of cand.slice(0,K)){const key=Math.min(i,j)+':'+Math.max(i,j);if(seen.has(key))continue;seen.add(key);out.push([x.bi,x.c,x.v,V[j].bi,V[j].c,V[j].v,Math.round(s*1000)/1000])}});
  return{edges:out,names:NAMES}}
module.exports={generate,stem,properNames};
if(require.main===module){const a=process.argv.slice(2),f=a.find(x=>x.endsWith('.json')),o=a.find(x=>x.endsWith('.csv'));
  const r=generate(JSON.parse(fs.readFileSync(f,'utf8')),{names:a.includes('--sin-nombres'),stem:a.includes('--raices')});
  console.log('enlaces computados: '+r.edges.length+(r.names.size?' · nombres propios excluidos: '+r.names.size:''));
  if(o)fs.writeFileSync(o,'fb,fc,fv,tb,tc,tv,sim\n'+r.edges.map(e=>e.join(',')).join('\n')+'\n')}
