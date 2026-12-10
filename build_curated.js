#!/usr/bin/env node
/* build_curated.js — NABRE Explorer v1.0.0 · capa curada desde OpenBible.info
 *
 * Sustituye a legacy/prepare.cs para la capa curada. OpenBible.info usa la numeración inglesa (ESV/KJV);
 * la NABRE usa la hebrea en el Antiguo Testamento. prepare.cs solo convertía Salmos, Malaquías, Joel y Daniel,
 * y 26,931 pares (5.3 %) caían en el versículo vecino. Este script convierte cada referencia con el mapeo
 * completo inglés→original de Copenhagen Alliance (data/versification_eng.json, datos CC BY-SA 4.0) y añade el
 * desplazamiento de Daniel 3:24 ss. → 3:91 ss. (adiciones griegas insertadas en la NABRE).
 *   Rangos:   se expanden hasta 12 versículos (misma regla que la versión preliminar).
 *   Votos:    si un par se repite, se suman (reproduce el 99.7 % de los votos de la versión preliminar).
 *   Descarte: referencias que siguen fuera de los rangos de la NABRE.
 * Uso: node build_curated.js nabre.json legacy/openbible_cross_references_2026-10-12.txt curated_links.csv
 *   salida: fb,fc,fv,tb,tc,tv,votes (índices de libro 0–72 en el orden del conjunto de datos; fb,fc,fv < tb,tc,tv)
 */
const fs=require('fs'),path=require('path');
const [,,dataF,obF,outF]=process.argv;
if(!outF){console.log('Uso: node build_curated.js nabre.json openbible.txt curated_links.csv');process.exit(1)}
const data=JSON.parse(fs.readFileSync(dataF,'utf8'));const names=data.map(b=>b.book);
const ch=data.map(b=>b.chapters.map(c=>c.verses.length));const off=[];let o=0;const chOff=ch.map(cs=>cs.map(n=>{const s=o;o+=n;return s}));
const eng=JSON.parse(fs.readFileSync(path.join(__dirname,'data','versification_eng.json'),'utf8'));
const emax={};for(const[k,v]of Object.entries(eng.maxVerses))emax[k]=v.map(Number);
const OS='Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
const US='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const EN='Genesis Exodus Leviticus Numbers Deuteronomy Joshua Judges Ruth 1Samuel 2Samuel 1Kings 2Kings 1Chronicles 2Chronicles Ezra Nehemiah Esther Job Psalms Proverbs Ecclesiastes SongofSongs Isaiah Jeremiah Lamentations Ezekiel Daniel Hosea Joel Amos Obadiah Jonah Micah Nahum Habakkuk Zephaniah Haggai Zechariah Malachi Matthew Mark Luke John Acts Romans 1Corinthians 2Corinthians Galatians Ephesians Philippians Colossians 1Thessalonians 2Thessalonians 1Timothy 2Timothy Titus Philemon Hebrews James 1Peter 2Peter 1John 2John 3John Jude Revelation'.split(' ');
const o2u={},u2i={};OS.forEach((x,i)=>{o2u[x]=US[i];u2i[US[i]]=names.indexOf(EN[i]);if(u2i[US[i]]<0)throw new Error('libro '+EN[i])});
const RE=/^(\w+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/;
function pr(s){const m=s.match(RE);const b=m[1],c=+m[2],v=+m[3],c2=m[4]?+m[4]:c,v2=m[5]?+m[5]:v;const out=[];let cc=c,vv=v;
  for(;;){out.push([b,cc,vv]);if(cc===c2&&vv===v2)break;vv++;if(emax[b]&&cc<=emax[b].length&&vv>emax[b][cc-1]&&cc<c2){cc++;vv=1}}return out}
const VM=new Map();
for(const[k,v]of Object.entries(eng.mappedVerses)){if(!(k.split(' ')[0] in u2i)||!RE.test(v)||!RE.test(k))continue;let a=pr(k),b=pr(v);
  if(a.length!==b.length){if(b.length===1)b=Array(a.length).fill(b[0]);else if(a.length===1){a=Array(b.length).fill(a[0]);b=Array(b.length).fill(b[0])}else continue}
  a.forEach((x,i)=>VM.set(x.join(' '),b[i]))}
function nab(u,c,v){let[b,cc,vv]=VM.get([u,c,v].join(' '))||[u,c,v];if(b==='DAN'&&cc===3&&vv>=24)vv+=67;const i=u2i[b];
  if(cc<1||cc>ch[i].length||vv<1||vv>ch[i][cc-1])return null;return[i,cc,vv]}
function expand(u,c,v,c2,v2){const out=[[c,v]];while(!(c===c2&&v===v2)&&out.length<12){v++;if(v>emax[u][c-1]){c++;v=1}if(c>emax[u].length)break;out.push([c,v])}return out}
const P=new Map();let lines=0,drop=0;
for(const l of fs.readFileSync(obF,'utf8').split(/\r?\n/).slice(1)){if(!l)continue;lines++;const[f,t,vo]=l.split('\t');
  const[fb,fc,fv]=f.split('.');const a=nab(o2u[fb],+fc,+fv);if(!a){drop++;continue}
  const tt=t.split('-'),[tb,tc,tv]=tt[0].split('.'),tu=o2u[tb];let vs=[[+tc,+tv]];
  if(tt[1]){const[eb,ec,ev]=tt[1].split('.');if(eb===tb)vs=expand(tu,+tc,+tv,+ec,+ev)}
  for(const[c,v]of vs){const b=nab(tu,c,v);if(!b){drop++;continue}const ga=chOff[a[0]][a[1]-1]+a[2],gb=chOff[b[0]][b[1]-1]+b[2];if(ga===gb)continue;
    const[x,y]=ga<gb?[a,b]:[b,a];const k=x.join(',')+','+y.join(',');P.set(k,(P.get(k)||0)+(+vo))}}
fs.writeFileSync(outF,'fb,fc,fv,tb,tc,tv,votes\n'+[...P].map(([k,v])=>k+','+v).join('\n')+'\n');
console.log(`referencias OpenBible: ${lines.toLocaleString('en-US')} · pares curados: ${P.size.toLocaleString('en-US')} · referencias fuera de rango: ${drop.toLocaleString('en-US')}`);
