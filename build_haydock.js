#!/usr/bin/env node
/* build_haydock.js — NABRE Explorer v1.0.0 · Catholic human layer (Haydock + Douay-Rheims)
 *
 * Source: Catholic Cross References (public domain, Unlicense), commit aa1b6ab:
 *   data/ccr/haydock-references.json  Haydock Bible (1811–1814): margin references + citations in the commentary notes
 *   data/ccr/cross-references.json    marginal references of the original Douay-Rheims (Rheims NT 1582, Douay OT 1609–1610)
 * Both are keyed to Douay-Rheims book names and Vulgate numbering. This script converts them to NABRE numbering:
 *   - book names: Douay-Rheims → NABRE (e.g. 3 Kings → 1 Kings, Osee → Hosea, Apocalypse → Revelation);
 *   - verses: Vulgate → original-language numbering with the Copenhagen Alliance mapping (data/versification_vul.json,
 *     commit 519af77), e.g. Vulgate Psalm 50 → Psalm 51, Malachias 4 → Malachi 3:19–24.
 *     Exceptions, because the NABRE keeps the Greek/Vulgate numbering there: Daniel 3:24–100, 13 and 14 and Baruch 6
 *     stay as they are (the mapping would move them to separate books or to Hebrew 3:24–33).
 * Excluded, and counted:
 *   - chapter-only references ("Genesis 22"): no verse to link;
 *   - any reference touching Tobit, Judith, Sirach or Esther: the Vulgate follows a different text there and its
 *     verse numbers cannot be converted by number (most chapters differ in length);
 *   - references that fall outside the NABRE verse ranges (including the empty chapters of the snapshot:
 *     Tobit 6, Wisdom 12, Daniel 11).
 * Target ranges are expanded up to 12 verses. Pairs are undirected and merged; `src` is a bit mask of the attesting
 * streams: 1 = Haydock margin, 2 = Haydock commentary notes, 4 = Douay-Rheims margin.
 *
 * Usage: node build_haydock.js nabre.json haydock_links.csv
 *   output: fb,fc,fv,tb,tc,tv,src  (book indices 0–72 in dataset order; fb,fc,fv < tb,tc,tv)
 */
const fs = require('fs'), path = require('path');
const [, , dataF, outF] = process.argv;
if (!outF) { console.log('Usage: node build_haydock.js nabre.json haydock_links.csv'); process.exit(1); }
const D = p => path.join(__dirname, 'data', p);
const data = JSON.parse(fs.readFileSync(dataF, 'utf8')); const names = data.map(b => b.book);
const ch = data.map(b => b.chapters.map(c => c.verses.length));
const chOff = []; { let o = 0; ch.forEach((cs, i) => { chOff[i] = cs.map(n => { const s = o; o += n; return s; }); }); }

// Douay-Rheims name → [USFM code in vul.json, NABRE dataset name]
const BOOKS = {
  'Genesis': ['GEN', 'Genesis'], 'Exodus': ['EXO', 'Exodus'], 'Leviticus': ['LEV', 'Leviticus'], 'Numbers': ['NUM', 'Numbers'],
  'Deuteronomy': ['DEU', 'Deuteronomy'], 'Josue': ['JOS', 'Joshua'], 'Judges': ['JDG', 'Judges'], 'Ruth': ['RUT', 'Ruth'],
  '1 Kings': ['1SA', '1Samuel'], '2 Kings': ['2SA', '2Samuel'], '3 Kings': ['1KI', '1Kings'], '4 Kings': ['2KI', '2Kings'],
  '1 Paralipomenon': ['1CH', '1Chronicles'], '2 Paralipomenon': ['2CH', '2Chronicles'],
  '1 Esdras': ['EZR', 'Ezra'], 'Esdras': ['EZR', 'Ezra'], '2 Esdras': ['NEH', 'Nehemiah'], 'Nehemias': ['NEH', 'Nehemiah'],
  'Tobias': ['TOB', 'Tobit'], 'Judith': ['JDT', 'Judith'], 'Esther': ['EST', 'Esther'],
  '1 Machabees': ['1MA', '1Maccabees'], '2 Machabees': ['2MA', '2Maccabees'], 'Job': ['JOB', 'Job'], 'Psalms': ['PSA', 'Psalms'],
  'Proverbs': ['PRO', 'Proverbs'], 'Ecclesiastes': ['ECC', 'Ecclesiastes'], 'Canticle of Canticles': ['SNG', 'SongofSongs'],
  'Wisdom': ['WIS', 'Wisdom'], 'Ecclesiasticus': ['SIR', 'Sirach'], 'Isaias': ['ISA', 'Isaiah'], 'Jeremias': ['JER', 'Jeremiah'],
  'Lamentations': ['LAM', 'Lamentations'], 'Baruch': ['BAR', 'Baruch'], 'Ezechiel': ['EZK', 'Ezekiel'], 'Daniel': ['DAN', 'Daniel'],
  'Osee': ['HOS', 'Hosea'], 'Joel': ['JOL', 'Joel'], 'Amos': ['AMO', 'Amos'], 'Abdias': ['OBA', 'Obadiah'], 'Jonas': ['JON', 'Jonah'],
  'Micheas': ['MIC', 'Micah'], 'Nahum': ['NAM', 'Nahum'], 'Habacuc': ['HAB', 'Habakkuk'], 'Sophonias': ['ZEP', 'Zephaniah'],
  'Aggeus': ['HAG', 'Haggai'], 'Zacharias': ['ZEC', 'Zechariah'], 'Malachias': ['MAL', 'Malachi'],
  'Matthew': ['MAT', 'Matthew'], 'Mark': ['MRK', 'Mark'], 'Luke': ['LUK', 'Luke'], 'John': ['JHN', 'John'],
  'Acts of the Apostles': ['ACT', 'Acts'], 'Romans': ['ROM', 'Romans'], '1 Corinthians': ['1CO', '1Corinthians'],
  '2 Corinthians': ['2CO', '2Corinthians'], 'Galatians': ['GAL', 'Galatians'], 'Ephesians': ['EPH', 'Ephesians'],
  'Philippians': ['PHP', 'Philippians'], 'Colossians': ['COL', 'Colossians'], '1 Thessalonians': ['1TH', '1Thessalonians'],
  '2 Thessalonians': ['2TH', '2Thessalonians'], '1 Timothy': ['1TI', '1Timothy'], '2 Timothy': ['2TI', '2Timothy'],
  'Titus': ['TIT', 'Titus'], 'Philemon': ['PHM', 'Philemon'], 'Hebrews': ['HEB', 'Hebrews'], 'James': ['JAS', 'James'],
  '1 Peter': ['1PE', '1Peter'], '2 Peter': ['2PE', '2Peter'], '1 John': ['1JN', '1John'], '2 John': ['2JN', '2John'],
  '3 John': ['3JN', '3John'], 'Jude': ['JUD', 'Jude'], 'Apocalypse': ['REV', 'Revelation'],
};
const UNMAPPABLE = new Set(['TOB', 'JDT', 'SIR', 'EST']);
const u2i = {}; for (const [, [u, n]] of Object.entries(BOOKS)) { const i = names.indexOf(n); if (i < 0) throw new Error('book ' + n); u2i[u] = i; }

// Vulgate → original verse mapping (same expansion rule as build_curated.js)
const vul = JSON.parse(fs.readFileSync(D('versification_vul.json'), 'utf8'));
const vmax = {}; for (const [k, v] of Object.entries(vul.maxVerses)) vmax[k] = v.map(Number);
const RE = /^(\w+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/;
function pr(s) { const m = s.match(RE); const b = m[1], c = +m[2], v = +m[3], c2 = m[4] ? +m[4] : c, v2 = m[5] ? +m[5] : v; const out = []; let cc = c, vv = v;
  for (;;) { out.push([b, cc, vv]); if (cc === c2 && vv === v2) break; vv++; if (vmax[b] && cc <= vmax[b].length && vv > vmax[b][cc - 1] && cc < c2) { cc++; vv = 1; } } return out; }
const keep = (k, v) => { const a = k.split(' ')[0], b = v.split(' ')[0];
  if (a !== b) return false;                                   // DAN→S3Y/SUS/BEL, BAR→LJE: the NABRE keeps them in place
  if (a === 'DAN' && /^DAN 3:(9[1-9]|100)/.test(k)) return false; // NABRE numbers Daniel 3 as the Vulgate does
  return a in u2i && !UNMAPPABLE.has(a); };
const VM = new Map();
for (const [k, v] of Object.entries(vul.mappedVerses)) { if (!RE.test(k) || !RE.test(v) || !keep(k, v)) continue; let a = pr(k), b = pr(v);
  if (a.length !== b.length) { if (b.length === 1) b = Array(a.length).fill(b[0]); else if (a.length === 1) { a = Array(b.length).fill(a[0]); b = Array(b.length).fill(b[0]); } else continue; }
  a.forEach((x, i) => VM.set(x.join(' '), b[i])); }

const S = { refs: 0, chapterOnly: 0, unmappable: 0, outOfRange: 0, self: 0, outside: 0 };
function nab(u, c, v) { const [b, cc, vv] = VM.get([u, c, v].join(' ')) || [u, c, v]; const i = u2i[b];
  if (cc < 1 || cc > ch[i].length || vv < 1 || vv > ch[i][cc - 1]) return null; return [i, cc, vv]; }
const TRE = /^(.+) (\d+)(?::(\d+)(?:-(\d+))?)?$/;
const P = new Map();
function add(srcBook, cv, target, bit) {
  S.refs++; const m = target.match(TRE), sb = BOOKS[srcBook];
  if (!m || !sb || !BOOKS[m[1]]) { S.outside++; return; }
  if (m[3] === undefined) { S.chapterOnly++; return; }
  const tu = BOOKS[m[1]][0], su = sb[0];
  if (UNMAPPABLE.has(su) || UNMAPPABLE.has(tu)) { S.unmappable++; return; }
  const [sc, sv] = cv.split(':').map(Number); const a = nab(su, sc, sv);
  const tc = +m[2], t0 = +m[3], t1 = m[4] ? Math.min(+m[4], t0 + 11) : t0; let any = false, inR = false;
  for (let tv = t0; tv <= t1; tv++) { const b = nab(tu, tc, tv); if (!a || !b) continue; inR = true;
    const ga = chOff[a[0]][a[1] - 1] + a[2], gb = chOff[b[0]][b[1] - 1] + b[2]; if (ga === gb) continue; any = true;
    const [x, y] = ga < gb ? [a, b] : [b, a]; const k = x.join(',') + ',' + y.join(','); P.set(k, (P.get(k) || 0) | bit); }
  if (!inR) S.outOfRange++; else if (!any) S.self++;
}
const hay = JSON.parse(fs.readFileSync(D('ccr/haydock-references.json'), 'utf8')).references;
for (const b in hay) for (const cv in hay[b]) for (const e of hay[b][cv]) { const bit = (e.streams.includes('margin') ? 1 : 0) | (e.streams.includes('notes') ? 2 : 0); for (const t of e.targets) add(b, cv, t, bit); }
const dr = JSON.parse(fs.readFileSync(D('ccr/cross-references.json'), 'utf8')).references;
for (const b in dr) for (const cv in dr[b]) for (const e of dr[b][cv]) for (const t of e.targets) add(b, cv, t, 4);

const rows = [...P].map(([k, v]) => k.split(',').map(Number).concat(v)).sort((p, q) => { for (let i = 0; i < 6; i++) if (p[i] !== q[i]) return p[i] - q[i]; return 0; });
fs.writeFileSync(outF, 'fb,fc,fv,tb,tc,tv,src\n' + rows.map(r => r.join(',')).join('\n') + '\n');
const f = n => n.toLocaleString('en-US'), used = S.refs - S.chapterOnly - S.unmappable - S.outOfRange - S.self - S.outside;
console.log(`references read: ${f(S.refs)} · chapter-only: ${f(S.chapterOnly)} · Tobit/Judith/Sirach/Esther: ${f(S.unmappable)} · out of NABRE range: ${f(S.outOfRange)} · self: ${f(S.self)} · outside the 73-book canon (3–4 Esdras): ${f(S.outside)}`);
console.log(`references used: ${f(used)} · verse pairs: ${f(P.size)}`);
module.exports = { BOOKS };
