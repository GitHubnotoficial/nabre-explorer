#!/usr/bin/env node
/* clean_headings.js — NABRE Explorer v1.0.0 · regla R2 + R2.1 (títulos al final del versículo)
 * Cuenta el TEXTO BÍBLICO PURO de bible-nabre-json-dataset, quitando todo encabezado editorial
 * que el scraping intercala en los versículos: partes ("II. The Story of..."), capítulos
 * ("Chapter 3 - Expulsion from Eden."), títulos de salmo ("Psalm 23 The Lord, Shepherd and Host -"),
 * estrofas ("I -", "Aleph -") y títulos de sección ("Teaching About Adultery.").
 * Conserva las inscripciones de los salmos que la NABRE numera como versículo ("A psalm of David.").
 * Palabra = secuencia máxima de letras [A-Za-z]+ (los números no cuentan).
 *
 * Uso:  node clean_headings.js nabre.json [--books] [--removed encabezados.txt]
 * Snapshot del paper: commit 768abdb del conjunto de datos (35,091 versículos).
 * Resultado esperado en ese snapshot: 814,435 palabras (73 libros; 816,141 sin R2.1).
 * Es una heurística declarada: su error estimado es de decenas de palabras (véase el paper, §4.3).
 */
const fs=require('fs');
const LOWER=new Set("of the and to in for a an on from with his their by when or that at not as into over against upon about under after before among through between without".split(' '));
const STARTERS=new Set("The A An In When At Then Now After On So But And This These Thus For As While Moses Jesus God".split(' '));
const HEB='Aleph|Beth|Gimel|Daleth|He|Waw|Zayin|Heth|Teth|Yodh|Kaph|Lamedh|Mem|Nun|Samekh|Ayin|Pe|Sadhe|Qoph|Resh|Shin|Taw';
function isTitle(s,minWords=2){
  if(/[,;!?“”"]/.test(s))return false;                 // los títulos no llevan comas ni comillas
  const ws=s.trim().split(/\s+/); if(ws.length<minWords||ws.length>14)return false;
  const sig=ws.filter(w=>!LOWER.has(w.toLowerCase().replace(/[^a-z]/g,'')));
  return sig.length>=1 && sig.every(w=>/^[A-Z0-9]/.test(w.replace(/^[(‘'’]/,'')));
}
// Regla R2: quita encabezados editoriales (partes, capítulos, salmos, secciones). No toca el texto.
function R2(t,book){
  const removed=[];const cut=(re)=>{t=t.replace(re,(m)=>{removed.push(m.trim());return ' '})};
  // "Chapter 3 - Expulsion from Eden." -> se quita marcador + título; si tras el marcador viene texto, solo el marcador
  t=t.replace(/(^|\s)Chapter [0-9A-Z]+ - ([^.!?]{2,110}?)\.(?=\s|$)/g,(m,pre,ti)=>{
    if(isTitle(ti.replace(/:/g,''))){removed.push(m.trim());return ' ';}
    return m;});
  cut(/(?:^|\s)Chapter [0-9A-Z]+ - /g);                                         // marcador "Chapter N - " sin título
  cut(/^\s*Preamble\.(?:\s+The Creation of the World)?(?=\s)/);                 // Gn 1:1
  t=t.replace(/^\s*[IVXLC]+\.\s+([^.,;!?“”]*?)\.(?=\s)/,(m,ti)=>{             // II. The Story ... - Terah.
    if(isTitle(ti.replace(/ - |:|—/g,' '))){removed.push(m.trim());return ' ';} return m;});
  // Encabezado de parte sin punto final: "VI. Covenant and Legislation at Mount Sinai In the third month..."
  t=t.replace(/^\s*[IVXLC]+\.\s+(.*)$/s,(m,rest)=>{
    const tk=rest.split(/\s+/);
    let k=tk.findIndex(w=>/^[a-z]/.test(w)&&!LOWER.has(w.replace(/[^a-z]/g,'')));
    if(k<1)return m;
    let s=k-1; while(s>0&&/^[a-z]/.test(tk[s]))s--;
    if(s>0&&STARTERS.has(tk[s-1]))s--;
    if(s<1)return m;
    removed.push(m.slice(0,m.indexOf(tk[0]))+tk.slice(0,s).join(' '));
    return ' '+tk.slice(s).join(' ');});
  if(book==='Psalms'){
    cut(/^\s*(?:First|Second|Third|Fourth|Fifth) Book—Psalms [0-9–-]+(?=\s)/);
    cut(/^\s*Psalm \d+\s+.*? - /);                                               // Psalm 23 The Lord, Shepherd and Host -
    cut(new RegExp('(?:^|\\s)(?:[IVXLC]+|'+HEB+') - ','g'));                   // estrofas "I - ", "Aleph - "
  }
  // Formato poético: "Chapter 2 Trust in God - My child..." y "Accusation and Appeal - Hear, O heavens"
  // (" - " con espacios es un separador del scraping; el texto NABRE usa la raya "—").
  t=t.replace(/(^|\s)Chapter [0-9A-Z]+ ([^-]{1,110}?) - /g,(m,pre,ti)=>{removed.push(m.trim());return ' ';});
  for(let k=0;k<2;k++){
    const m=t.match(/^\s*([^.!?]{1,110}?) - /);
    if(m&&isTitle(m[1].replace(/,/g,''),1)){removed.push(m[0].trim());t=t.slice(m[0].length);}else break;
  }
  // Título intercalado a mitad de versículo tras fin de frase: "...favor: Sarah’s Prayer for Death - “Blessed..."
  t=t.replace(/([.:;”’?!])\s+((?:[IVXLC]+\.\s+)?[^.!?“”]{2,110}?) - /g,(m,p,ti)=>{
    const clean=ti.replace(/^[IVXLC]+\.\s+/,'').replace(/ - |:|,/g,' ');
    if(isTitle(clean,1)){removed.push(ti.trim()+' -');return p+' ';} return m;});
  for(let k=0;k<3;k++){                                                          // títulos de sección al inicio del versículo
    const m=t.match(/^\s*([^.!?:]{2,110}?)\.\s+(?=[A-Z“‘"(])/);
    if(m&&isTitle(m[1])){removed.push(m[1]);t=t.slice(m[0].length);}else break;
  }
  // R2.1: título de sección pegado al FINAL del versículo tras fin de frase: "...wandered. Abram and Sarai in Egypt"
  t=t.replace(/\s+/g,' ').trim();
  const mt=t.match(/([.?!”’])\s+([A-Z‘][^.!?“”]{2,110}?)\.?$/);
  if(mt&&isTitle(mt[2].replace(/[:,—-]/g,' '))){removed.push(mt[2]);t=t.slice(0,mt.index+1);}
  return {text:t,removed};
}
module.exports={R2,isTitle};
if(require.main===module){
  const args=process.argv.slice(2);const file=args.find(a=>!a.startsWith('--'));
  if(!file){console.log('Uso: node clean_headings.js nabre.json [--books] [--removed archivo.txt]');process.exit(1);}
  const d=JSON.parse(fs.readFileSync(file,'utf8'));
  const cnt=t=>(t.match(/[A-Za-z]+/g)||[]).length;
  const DEUT=new Set(['Tobit','Judith','1Maccabees','2Maccabees','Wisdom','Sirach','Baruch']);
  let tot=0,w66=0,raw=0,verses=0,rem=[],rows=[];
  for(const b of d){let w=0;for(const c of b.chapters)for(const v of c.verses){verses++;const t=v.text||'';raw+=cnt(t);
    const r=R2(t,b.book);w+=cnt(r.text);for(const x of r.removed)rem.push(`${b.book} ${c.chapter}:${v.verse}\t${x}`);}
    rows.push([b.book,w]);tot+=w;if(!DEUT.has(b.book))w66+=w;}
  const P=7**7,pct=n=>(n/P*100).toFixed(2)+'%',f=n=>n.toLocaleString('en-US');
  console.log(`libros ${d.length} · versículos ${f(verses)}`);
  console.log(`texto crudo (con encabezados)      ${f(raw).padStart(9)}  ${pct(raw)}`);
  console.log(`texto bíblico puro, 73 libros (R2) ${f(tot).padStart(9)}  ${pct(tot)}  Δ7^7 = ${f(tot-P)}`);
  console.log(`encabezados retirados              ${f(rem.length).padStart(9)}  (${f(raw-tot)} palabras)`);
  if(args.includes('--books'))rows.forEach(([b,w])=>console.log(`  ${b.padEnd(16)}${f(w).padStart(8)}`));
  const ri=args.indexOf('--removed');if(ri>=0&&args[ri+1]){fs.writeFileSync(args[ri+1],rem.join('\n'));console.log('lista de encabezados: '+args[ri+1]);}
}
