using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// Builds the complete 73-book NABRE analysis dataset:
//  1. cleans verse texts (strips embedded chapter/section/psalm headings)
//  2. detects per-psalm verse-numbering offsets (NABRE numbers titles as verses)
//  3. maps the OpenBible.info 66-book cross-references onto NABRE versification
//  4. computes cross-references for the 7 deuterocanonical books (TF-IDF cosine)
//  5. writes bible_clean.json, crossrefs.csv, bookmeta.json, report.txt
public class Program {
    class VerseRec { public int bi, ch, v; public string raw, clean; }
    static List<string> books = new List<string>();
    static List<VerseRec> verses = new List<VerseRec>();
    static Dictionary<string, int> vkey = new Dictionary<string, int>();   // "bi.ch.v" -> flat idx
    static Dictionary<string, int> maxV = new Dictionary<string, int>();   // "bi.ch"   -> max verse no.
    static Dictionary<string, string[]> chaptersOf = new Dictionary<string, string[]>(); // book -> raw verse texts by (ch,v)

    static readonly Regex rxRomHead  = new Regex(@"^[IVXLC]{1,4}\.\s+");
    static readonly Regex rxRomMark  = new Regex(@"^[IVXLC]{1,4}\s-\s");
    static readonly Regex rxRomInline= new Regex(@"(?:^|(?<=[.!?]\s))[IVXLC]{1,4}\s-\s");
    static readonly Regex rxChapNear = new Regex(@"^.{0,60}?Chapter\s+\d+\b", RegexOptions.Singleline);
    static readonly Regex rxHeadStart= new Regex(@"^(Psalm\s+\d+\s|Chapter\s+\d+(\s|-)|Foreword\b|Preamble\b|Appendix\b|Introduction\b|Conclusion\b|Prologue\b|Epilogue\b|Dedication\b|Superscription\b)");
    static readonly Regex rxWs       = new Regex(@"\s+");
    static readonly Regex rxLetters  = new Regex(@"[A-Za-z]+");
    static readonly Regex rxRef      = new Regex(@"^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)(?:-([1-3]?[A-Za-z]+)\.(\d+)\.(\d+))?$");

    static HashSet<string> stop = new HashSet<string>(
        "a an the and or but if then than that this these those of in on at to for from with without within into onto over under above below by as is are was were be been being am do does did done have has had having he she it they them their his her its our your my we you i me us who whom whose which what when where why how not no nor so also too very just only own same such can could will would shall should may might must let there here now all any both each few more most other some again further once because while during before after up down out off about against between through t don should ve ll d m o re y ain aren couldn didn doesn hadn hasn haven isn ma mightn mustn needn shan shouldn wasn weren won wouldn said says saying say saith unto thee thou thy thine hath ye".Split(' '));

    static string K(int bi, int ch, int v) { return bi + "." + ch + "." + v; }

    static string CleanText(string raw, bool isV1) {
        string t = raw.Trim();
        for (int iter = 0; iter < 6; iter++) {
            Match m = rxRomHead.Match(t);
            if (m.Success) { t = t.Substring(m.Length).Trim(); continue; }
            m = rxRomMark.Match(t);
            if (m.Success) { t = t.Substring(m.Length).Trim(); continue; }
            bool head = rxHeadStart.IsMatch(t) || rxChapNear.IsMatch(t);
            if (head) {
                int i = t.IndexOf(" - ");
                if (i >= 0 && i <= 300) { t = t.Substring(i + 3).Trim(); continue; }
            }
            break;
        }
        t = rxRomInline.Replace(t, "");
        if (isV1) {
            int p = t.IndexOf(". ");
            if (p > 0 && p <= 60) {
                string cand = t.Substring(0, p);
                string[] w = cand.Split(' ');
                if (w.Length >= 2 && w.Length <= 5 && !cand.Contains(",") && !cand.Contains(";") && !cand.Contains(":")) {
                    int caps = 0; bool letters = true;
                    foreach (string word in w) {
                        if (word.Length == 0 || !word.All(char.IsLetter)) { letters = false; break; }
                        if (char.IsUpper(word[0])) caps++;
                    }
                    if (letters && caps >= 2) t = t.Substring(p + 2);
                }
            }
            Match sw = Regex.Match(t, @"^[A-Z][a-z]{2,11}\.\s+[A-Z]");
            if (sw.Success) t = t.Substring(t.IndexOf(". ") + 2);
        }
        return rxWs.Replace(t, " ").Trim();
    }

    static void Main(string[] args) {
        string biblePath = args[0], xrefPath = args[1], outDir = args[2];
        Directory.CreateDirectory(outDir);
        var report = new StringBuilder();
        Action<string> log = s => { Console.WriteLine(s); report.AppendLine(s); };

        // ---------- 1. Parse NABRE ----------
        var jss = new JavaScriptSerializer(); jss.MaxJsonLength = int.MaxValue;
        var root = jss.Deserialize<List<Dictionary<string, object>>>(File.ReadAllText(biblePath));
        foreach (var bk in root) {
            string name = (string)bk["book"];
            books.Add(name);
            int bi = books.Count - 1;
            foreach (Dictionary<string, object> ch in (ArrayList)bk["chapters"]) {
                int cn = Convert.ToInt32(ch["chapter"]);
                int mx = 0;
                foreach (Dictionary<string, object> vv in (ArrayList)ch["verses"]) {
                    int vn = Convert.ToInt32(vv["verse"]);
                    verses.Add(new VerseRec { bi = bi, ch = cn, v = vn, raw = (string)vv["text"] });
                    vkey[K(bi, cn, vn)] = verses.Count - 1;
                    if (vn > mx) mx = vn;
                }
                maxV[bi + "." + cn] = mx;
            }
        }
        log("BOOKS: " + books.Count + "   VERSES: " + verses.Count);

        // ---------- 2. Clean texts ----------
        foreach (var vr in verses) vr.clean = CleanText(vr.raw, vr.v == 1);
        long words = 0, wordsWS = 0;
        var uniqPerBook = new Dictionary<int, HashSet<string>>();
        foreach (var vr in verses) {
            wordsWS += vr.clean.Length == 0 ? 0 : vr.clean.Split(' ').Length;
            foreach (Match m in rxLetters.Matches(vr.clean)) { words++; }
            int bi = vr.bi;
            HashSet<string> s;
            if (!uniqPerBook.TryGetValue(bi, out s)) uniqPerBook[bi] = s = new HashSet<string>();
            foreach (Match m in rxLetters.Matches(vr.clean.ToLowerInvariant())) s.Add(m.Value);
        }
        log("WORDS (letter tokens): " + words + "   WORDS (space tokens): " + wordsWS);

        // ---------- 3. Psalm numbering offsets (KJV/ESV verse n -> NABRE n+offset) ----------
        var psOff = new int[151];   // index = chapter
        int psIdx = books.IndexOf("Psalms");
        if (psIdx >= 0) {
            var byCh = new Dictionary<int, List<VerseRec>>();
            foreach (var vr in verses) if (vr.bi == psIdx) { if (!byCh.ContainsKey(vr.ch)) byCh[vr.ch] = new List<VerseRec>(); byCh[vr.ch].Add(vr); }
            int detected = 0;
            foreach (int ch in byCh.Keys.OrderBy(x => x)) {
                var rxBody = new Regex(@"(?:^|(?<=[.!?]\s))I\s-\s|^I\s-\s");
                VerseRec first = byCh[ch].FirstOrDefault(v => rxBody.IsMatch(v.raw));
                if (first != null) { psOff[ch] = first.v - 1; if (psOff[ch] > 0) detected++; }
            }
            log("Psalm title-offsets detected in " + detected + " psalms");
        }

        // ---------- 4. Map OpenBible cross-references ----------
        var obMap = new Dictionary<string, int> {
            {"Gen",0},{"Exod",1},{"Lev",2},{"Num",3},{"Deut",4},{"Josh",5},{"Judg",6},{"Ruth",7},
            {"1Sam",8},{"2Sam",9},{"1Kgs",10},{"2Kgs",11},{"1Chr",12},{"2Chr",13},{"Ezra",14},{"Neh",15},
            {"Esth",18},{"Job",21},{"Ps",22},{"Prov",23},{"Eccl",24},{"Song",25},{"Isa",28},{"Jer",29},
            {"Lam",30},{"Ezek",32},{"Dan",33},{"Hos",34},{"Joel",35},{"Amos",36},{"Obad",37},{"Jonah",38},
            {"Mic",39},{"Nah",40},{"Hab",41},{"Zeph",42},{"Hag",43},{"Zech",44},{"Mal",45},
            {"Matt",46},{"Mark",47},{"Luke",48},{"John",49},{"Acts",50},{"Rom",51},{"1Cor",52},{"2Cor",53},
            {"Gal",54},{"Eph",55},{"Phil",56},{"Col",57},{"1Thess",58},{"2Thess",59},{"1Tim",60},{"2Tim",61},
            {"Titus",62},{"Phlm",63},{"Heb",64},{"Jas",65},{"1Pet",66},{"2Pet",67},{"1John",68},{"2John",69},
            {"3John",70},{"Jude",71},{"Rev",72}
        };
        // Resolve one endpoint (book abbrev, ch, v) to NABRE (bi, ch, v) or null
        Func<string, int, int, int[]> resolve = (ab, ch, v) => {
            int bi;
            if (!obMap.TryGetValue(ab, out bi)) return null;
            if (ab == "Mal" && ch == 4) { ch = 3; v += 18; }
            else if (ab == "Joel" && ch == 2 && v >= 28) { ch = 3; v -= 27; }
            else if (ab == "Joel" && ch == 3) { ch = 4; }
            else if (ab == "Dan" && ch == 3 && v >= 24) { v += 67; }
            else if (ab == "Ps") { v += psOff[ch]; }
            int mx;
            if (!maxV.TryGetValue(bi + "." + ch, out mx) || v < 1 || v > mx) return null;
            return new int[3] { bi, ch, v };
        };
        var pairs = new Dictionary<long, int>();   // canonical flat-idx pair -> summed votes
        int nLines = 0, nMappedLines = 0, nBad = 0, nRange = 0;
        foreach (string line in File.ReadAllLines(xrefPath)) {
            if (nLines == 0) { nLines++; continue; }  // header
            nLines++;
            string[] f = line.Split('\t');
            if (f.Length < 3) continue;
            int votes; if (!int.TryParse(f[2], NumberStyles.Integer, CultureInfo.InvariantCulture, out votes)) continue;
            var mFrom = rxRef.Match(f[0]); if (!mFrom.Success) { nBad++; continue; }
            var mTo = rxRef.Match(f[1]); if (!mTo.Success) { nBad++; continue; }
            var fromA = resolve(mFrom.Groups[1].Value, int.Parse(mFrom.Groups[2].Value), int.Parse(mFrom.Groups[3].Value));
            if (fromA == null) { nBad++; continue; }
            int fi = vkey[K(fromA[0], fromA[1], fromA[2])];
            // expand 'to' range (cap 12); anchor 'from' range at start
            if (mTo.Groups[4].Success) {
                nRange++;
                var toA = resolve(mTo.Groups[4].Value, int.Parse(mTo.Groups[5].Value), int.Parse(mTo.Groups[6].Value));
                var toB = resolve(mTo.Groups[1].Value, int.Parse(mTo.Groups[2].Value), int.Parse(mTo.Groups[3].Value));
                if (toA == null && toB == null) { nBad++; continue; }
                int ti = toB == null ? vkey[K(toA[0], toA[1], toA[2])] : vkey[K(toB[0], toB[1], toB[2])];
                int end = toA == null ? ti : vkey[K(toA[0], toA[1], toA[2])];
                int cnt = 0;
                for (int x = ti; x <= end && cnt < 12; x++, cnt++) {
                    var vr = verses[x];
                    if (!vkey.ContainsKey(K(vr.bi, vr.ch, vr.v))) continue;
                    AddPair(pairs, fi, x, votes);
                }
            } else {
                var toA = resolve(mTo.Groups[1].Value, int.Parse(mTo.Groups[2].Value), int.Parse(mTo.Groups[3].Value));
                if (toA == null) { nBad++; continue; }
                AddPair(pairs, fi, vkey[K(toA[0], toA[1], toA[2])], votes);
            }
            nMappedLines++;
        }
        log("OpenBible: lines=" + nLines + " mapped=" + nMappedLines + " bad/dropped=" + nBad + " rangeRefs=" + nRange + " uniquePairs=" + pairs.Count);

        // ---------- 5. TF-IDF cross-references for the 7 deuterocanonical books ----------
        var deutero = new HashSet<int> { books.IndexOf("Tobit"), books.IndexOf("Judith"), books.IndexOf("1Maccabees"), books.IndexOf("2Maccabees"), books.IndexOf("Wisdom"), books.IndexOf("Sirach"), books.IndexOf("Baruch") };
        int N = verses.Count;
        var tfs = new List<Dictionary<string, int>>(N);
        var df = new Dictionary<string, int>();
        for (int i = 0; i < N; i++) {
            var d = new Dictionary<string, int>();
            foreach (Match m in rxLetters.Matches(verses[i].clean.ToLowerInvariant())) {
                string w = m.Value;
                if (w.Length < 2 || stop.Contains(w)) continue;
                int c; d[w] = d.TryGetValue(w, out c) ? c + 1 : 1;
            }
            tfs.Add(d);
            foreach (string term in d.Keys) { int c; df[term] = df.TryGetValue(term, out c) ? c + 1 : 1; }
        }
        var normW = new List<Dictionary<string, double>>(N);
        var postings = new Dictionary<string, List<KeyValuePair<int, double>>>();
        for (int i = 0; i < N; i++) {
            var w = new Dictionary<string, double>(); double ss = 0;
            foreach (var kv in tfs[i]) {
                double wt = (1 + Math.Log(kv.Value)) * Math.Log((double)N / df[kv.Key]);
                w[kv.Key] = wt; ss += wt * wt;
            }
            double nrm = Math.Sqrt(ss);
            var nw = new Dictionary<string, double>();
            foreach (var kv in w) {
                double v = nrm > 0 ? kv.Value / nrm : 0;
                nw[kv.Key] = v;
                if (df[kv.Key] <= 2500) {
                    List<KeyValuePair<int, double>> p;
                    if (!postings.TryGetValue(kv.Key, out p)) postings[kv.Key] = p = new List<KeyValuePair<int, double>>();
                    p.Add(new KeyValuePair<int, double>(i, v));
                }
            }
            normW.Add(nw);
        }
        double SIM_MIN = 0.26; int TOPK = 10;
        var computed = new List<Tuple<int, int, double>>();
        var emitted = new HashSet<long>();
        for (int i = 0; i < N; i++) {
            if (!deutero.Contains(verses[i].bi)) continue;
            var scores = new Dictionary<int, double>();
            var shared = new Dictionary<int, int>();
            foreach (var kv in normW[i]) {
                List<KeyValuePair<int, double>> p;
                if (!postings.TryGetValue(kv.Key, out p)) continue;
                foreach (var post in p) {
                    int j = post.Key;
                    if (j == i) continue;
                    if (verses[j].bi == verses[i].bi && verses[j].ch == verses[i].ch) continue;
                    double s; scores[j] = scores.TryGetValue(j, out s) ? s + kv.Value * post.Value : kv.Value * post.Value;
                    int c; shared[j] = shared.TryGetValue(j, out c) ? c + 1 : 1;
                }
            }
            var cands = new List<KeyValuePair<int, double>>();
            foreach (var kv in scores) {
                int sh = shared[kv.Key];
                if (kv.Value >= 0.30 && sh >= 3) cands.Add(kv);
                else if (kv.Value >= SIM_MIN && sh >= 4) cands.Add(kv);
            }
            cands.Sort((a, b) => b.Value.CompareTo(a.Value));
            int k = 0;
            foreach (var c in cands) {
                if (k >= TOPK) break;
                long key = Math.Min(i, c.Key) * 1000000L + Math.Max(i, c.Key);
                if (emitted.Contains(key)) { k++; continue; }
                emitted.Add(key);
                computed.Add(Tuple.Create(i, c.Key, c.Value));
                k++;
            }
        }
        log("Computed deuterocanonical cross-references: " + computed.Count);

        // ---------- 6. Write outputs ----------
        var sb = new StringBuilder();
        sb.Append("[");
        for (int i = 0; i < verses.Count; i++) {
            if (i > 0) sb.Append(",");
            sb.Append("[").Append(verses[i].bi).Append(",").Append(verses[i].ch).Append(",").Append(verses[i].v).Append(",").Append(jss.Serialize(verses[i].clean)).Append("]");
        }
        sb.Append("]");
        File.WriteAllText(outDir + @"\bible_clean.json", sb.ToString());

        using (var w = new StreamWriter(outDir + @"\crossrefs.csv", false, Encoding.UTF8)) {
            w.WriteLine("fb,fc,fv,tb,tc,tv,votes,src,sim");
            foreach (var kv in pairs) {
                long a = kv.Key / 1000000L, b = kv.Key % 1000000L;
                var A = verses[(int)a]; var B = verses[(int)b];
                w.WriteLine(A.bi + "," + A.ch + "," + A.v + "," + B.bi + "," + B.ch + "," + B.v + "," + kv.Value + ",0,");
            }
            foreach (var t in computed) {
                var A = verses[t.Item1]; var B = verses[t.Item2];
                w.WriteLine(A.bi + "," + A.ch + "," + A.v + "," + B.bi + "," + B.ch + "," + B.v + ",,1," + t.Item3.ToString("0.000", CultureInfo.InvariantCulture));
            }
        }
        log("TOTAL cross-references in dataset: " + (pairs.Count + computed.Count));

        // book metadata
        var bm = new StringBuilder();
        bm.Append("{\"books\":[");
        for (int i = 0; i < books.Count; i++) {
            int chC = 0, vsC = 0; long wC = 0, wWSC = 0;
            foreach (var vr in verses) if (vr.bi == i) {
                vsC++; wWSC += vr.clean.Length == 0 ? 0 : vr.clean.Split(' ').Length;
                wC += rxLetters.Matches(vr.clean).Count;
            }
            foreach (var mk in maxV.Keys) if (mk.StartsWith(i + ".")) chC++;
            if (i > 0) bm.Append(",");
            bm.Append("{\"name\":").Append(jss.Serialize(books[i])).Append(",\"section\":\"").Append(Sec(i))
              .Append("\",\"chapters\":").Append(chC).Append(",\"verses\":").Append(vsC)
              .Append(",\"words\":").Append(wC).Append(",\"wordsWS\":").Append(wWSC)
              .Append(",\"uniq\":").Append(uniqPerBook[i].Count).Append("}");
        }
        bm.Append("],\"psalmOffsets\":[").Append(string.Join(",", psOff.Skip(1).Select(x => x.ToString()))).Append("]}");
        File.WriteAllText(outDir + @"\bookmeta.json", bm.ToString());

        // sample computed refs for eyeball QA
        log("\n--- SAMPLE computed refs (QA) ---");
        var rnd = new Random(7);
        foreach (var t in computed.OrderBy(x => rnd.Next()).Take(20)) {
            var A = verses[t.Item1]; var B = verses[t.Item2];
            string sa = books[A.bi] + " " + A.ch + ":" + A.v + "  " + (A.clean.Length > 60 ? A.clean.Substring(0, 60) : A.clean);
            string sb2 = books[B.bi] + " " + B.ch + ":" + B.v + "  " + (B.clean.Length > 60 ? B.clean.Substring(0, 60) : B.clean);
            log("  " + t.Item3.ToString("0.00") + "  " + sa + "\n         -> " + sb2);
        }
        File.WriteAllText(outDir + @"\report.txt", report.ToString());
        log("\nDONE. Outputs in " + outDir);
    }

    static string Sec(int i) {
        if (i <= 4) return "Pentateuch"; if (i <= 20) return "Historical"; if (i <= 27) return "Wisdom";
        if (i <= 45) return "Prophets"; if (i <= 49) return "Gospels"; if (i == 50) return "Acts";
        if (i <= 71) return "Epistles"; return "Apocalyptic";
    }

    static void AddPair(Dictionary<long, int> pairs, int a, int b, int votes) {
        if (a == b) return;
        long key = Math.Min(a, b) * 1000000L + Math.Max(a, b);
        int prev; pairs[key] = pairs.TryGetValue(key, out prev) ? prev + votes : votes;
    }
}
