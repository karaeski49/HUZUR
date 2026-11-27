// Huzur: uygulamadaki ayetlerin Arapça metnini Tanzil metniyle karşılaştırır.
// Kullanım: node tools/ayet-dogrula.js [index.html yolu] [Tanzil metin dosyası]
// Çıktı: ayet-raporu.txt (ve ekrana aynısı). Hadis kaynaklı dualar atlanır.
const fs = require("fs");
const path = require("path");

const htmlPath = process.argv[2] || "index.html";
let tanzilPath = process.argv[3];

function findTxt(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findTxt(p); if (r) return r; }
    else if (/\.txt$/i.test(e.name)) return p;
  }
  return null;
}
if (!tanzilPath) {
  const dir = "node_modules/ar.tanzil.quran-simple.txt";
  if (!fs.existsSync(dir)) { console.error("HATA: " + dir + " bulunamadı."); process.exit(1); }
  tanzilPath = findTxt(dir);
}
if (!tanzilPath) { console.error("HATA: Tanzil metin dosyası bulunamadı."); process.exit(1); }

// Tanzil: "sure|ayet|metin" satırları
const quran = {};
let n = 0;
const raw = fs.readFileSync(tanzilPath, "utf8").split(/\r?\n/);
for (const line of raw) {
  const m = line.match(/^(\d+)\|(\d+)\|(.+)$/);
  if (m) { quran[m[1] + ":" + m[2]] = m[3]; n++; }
}
if (n < 6000) {
  console.error("HATA: Beklenen biçimde yalnızca " + n + " ayet okundu. İlk satırlar:");
  console.error(raw.slice(0, 5).join("\n"));
  process.exit(1);
}

// Uygulamadaki dizi
const html = fs.readFileSync(htmlPath, "utf8");
const start = html.indexOf("const VERSES = [");
const end = html.indexOf("\n];", start);
if (start < 0 || end < 0) { console.error("HATA: VERSES dizisi bulunamadı."); process.exit(1); }
const VERSES = new Function("return " + html.slice(start + "const VERSES = ".length, end + 2))();

// Harekeleri ve yazım farklarını sadeleştir; harf iskeletini karşılaştır
function norm(s) {
  return s
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[ئى]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ء/g, "")
    .replace(/[^ء-ي]/g, "");
}

function refs(src) {
  const m = src.match(/(\d+)\/(\d+)(?:-(\d+))?(?: ve (\d+))?/);
  if (!m) return null;
  const sure = m[1];
  const list = [];
  if (m[3]) for (let a = +m[2]; a <= +m[3]; a++) list.push(a);
  else { list.push(+m[2]); if (m[4]) list.push(+m[4]); }
  return list.map(a => sure + ":" + a);
}

const out = [];
let ok = 0, parca = 0, fark = 0, atla = 0;
VERSES.forEach((v, i) => {
  const r = refs(v.src);
  if (!r) { atla++; out.push(`#${i} ATLANDI  ${v.src}`); return; }
  const missing = r.filter(k => !quran[k]);
  if (missing.length) { fark++; out.push(`#${i} HATA     ${v.src}: Tanzil'de yok: ${missing.join(", ")}`); return; }
  const ref = norm(r.map(k => quran[k]).join(""));
  const app = norm(v.ar);
  if (app === ref) { ok++; out.push(`#${i} TAM      ${v.src}`); return; }
  if (ref.indexOf(app) >= 0) { parca++; out.push(`#${i} PARÇA    ${v.src}: metin ayetin bir bölümü, harfler uyuyor`); return; }
  // "ve" ile birleşen ayetlerde (örn. 3 ve 5) parçaları ayrı ayrı dene
  const parts = r.map(k => norm(quran[k]));
  if (parts.some(p => p.indexOf(app) >= 0)) { parca++; out.push(`#${i} PARÇA    ${v.src}: tek ayetin bölümü, harfler uyuyor`); return; }
  fark++;
  let p = 0;
  while (p < app.length && p < ref.length && app[p] === ref[p]) p++;
  out.push(`#${i} FARKLI   ${v.src}: ilk ${p} harf aynı, ${p + 1}. harften itibaren ayrılıyor`);
  out.push(`          uygulama: ${v.ar}`);
  out.push(`          Tanzil  : ${r.map(k => quran[k]).join(" ")}`);
});

const head = [
  "Huzur ayet doğrulama raporu",
  "Kaynak: Tanzil (simple) metni, " + n + " ayet okundu.",
  "Not: harekeler ve yazım varyantları yok sayılır, yalnızca harf iskeleti karşılaştırılır.",
  "Özet: " + ok + " tam, " + parca + " parça (uyuyor), " + fark + " farklı/hatalı, " + atla + " atlandı (hadis).",
  ""
];
const text = head.concat(out).join("\n") + "\n";
fs.writeFileSync("ayet-raporu.txt", text, "utf8");
console.log(text);
