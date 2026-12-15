import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createHash } from "crypto";
import { Model } from "@ironcalc/nodejs";
import { ciktiCikar, hucre, parametreSonSatir, primSatirSayisi, sayfaIndeksi, type SayfaIndeks } from "./cikti";
import { donustur } from "./donustur";
import { GIDER, GIRDI_BOLGELERI, HEDEF_SAYFALAR, MAKRO, PARAMETRE, PRIM, SAYFA } from "./sema";
import type { Dogrulama, GiderVeri, HucreDeger, MakroTablo, ModelMeta, ParametreSatir, PrimSatir } from "./types";

export type HazirlaSonuc = { bytes: Buffer; meta: ModelMeta; gider: GiderVeri; log: string[] };

type Formul = { s: number; r: number; c: number; f: string };

const sayi = (v: HucreDeger): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const metin = (v: HucreDeger): string => (v === null || v === undefined ? "" : String(v).trim());

/** Excel'in eski formüllere eklediği örtük kesişim (@) — dizi formüllerini skalere indirger. */
function ortukKesisimiKaldir(f: string): string {
  if (!f.includes("@")) return f;
  return f
    .split(/("[^"]*")/)
    .map((p) => (p.startsWith('"') ? p : p.replace(/@(?=[A-Za-z_'$\u00C0-\u024F])/g, "")))
    .join("");
}

function degerEsit(excel: HucreDeger, motor: HucreDeger): "esit" | "sayi" | "metin" {
  if (typeof excel === "number") {
    const m = typeof motor === "number" ? motor : motor === null ? 0 : NaN;
    return Math.abs(m - excel) <= Math.max(1, Math.abs(excel) * 1e-6) ? "esit" : "sayi";
  }
  if (typeof excel === "string") {
    if (typeof motor === "string" && motor.startsWith("#")) return excel === motor ? "esit" : "sayi";
    const n = (s: string) => s.replace(/\s+/g, " ").trim();
    return n(excel) === n(String(motor ?? "")) ? "esit" : "metin";
  }
  if (typeof excel === "boolean") return excel === motor ? "esit" : "sayi";
  return "esit";
}

const kolonAdi = (n: number) => {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
const kolonNo = (s: string) => [...s].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);

const REF = /(?:'([^']+)'!|([A-Za-z0-9_\u00C0-\u024F.]+)!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/g;
const TAM_SUTUN = /(?<![A-Za-z0-9_$:.!])(?:('[^']+'!|[A-Za-z0-9_\u00C0-\u024F.]+!)?)(\$?)([A-Z]{1,3}):(\$?)([A-Z]{1,3})(?![A-Za-z0-9_(:])/g;

type Aralik = { s: number; r1: number; r2: number; c1: number; c2: number; kullanan: number[]; ateslendi: boolean };

/**
 * Girdi bölgelerinden etkilenen ve hedef sayfaların ihtiyaç duyduğu formülleri bulur.
 * Dönüş: aktif[i] = 1 ise formül her hesaplamada çalışır; diğerleri değere dondurulur.
 */
function bagimlilikAnalizi(model: Model, idx: SayfaIndeks, formuller: Formul[], log: string[]) {
  const adlar = new Map<string, string>();
  for (const d of model.getDefinedNameList()) if (!d.name.startsWith("_xlnm") && d.scope == null) adlar.set(d.name, d.formula);
  const sayfaAdi = new Map([...idx].map(([ad, i]) => [i, ad]));

  const fIndex = new Map<string, number>();
  formuller.forEach((x, i) => fIndex.set(`${x.s}|${x.r}|${x.c}`, i));

  const araliklar = new Map<string, Aralik>();
  const araligi: Aralik[][] = formuller.map(() => []);
  const indirect = new Set<number>();

  formuller.forEach(({ s, f }, i) => {
    if (/INDIRECT\(/.test(f)) indirect.add(i);
    let g = f.replace(/"[^"]*"/g, '""');
    for (const [ad, ref] of adlar) g = g.replace(new RegExp(`(?<![A-Za-z0-9_.])${ad}(?![A-Za-z0-9_(])`, "g"), ref);
    g = g.replace(TAM_SUTUN, (_m, sp = "", _d1, c1, _d2, c2) => `${sp}${c1}1:${c2}1048576`);
    g = g.replace(/OFFSET\(((?:'[^']+'!|[A-Za-z0-9_\u00C0-\u024F.]+!)?)\$?([A-Z]{1,3})\$?(\d+),/g, (_m, sp, col, row) => {
      return `OFFSET(${sp}${col}${row}:${kolonAdi(kolonNo(col) + 40)}${+row + 40},`;
    });
    for (const m of g.matchAll(REF)) {
      const ad = m[1] ?? m[2];
      const s2 = ad ? idx.get(ad) : s;
      if (s2 === undefined) continue;
      const c1 = kolonNo(m[3]);
      const r1 = +m[4];
      const c2 = m[5] ? kolonNo(m[5]) : c1;
      const r2 = m[6] ? +m[6] : r1;
      const k = `${s2}|${r1}|${r2}|${c1}|${c2}`;
      let a = araliklar.get(k);
      if (!a) araliklar.set(k, (a = { s: s2, r1, r2, c1, c2, kullanan: [], ateslendi: false }));
      a.kullanan.push(i);
      araligi[i].push(a);
    }
  });

  // Kirli: girdi bölgelerinden etkilenen formüller (ileri yayılım)
  const sutunAralik = new Map<string, Aralik[]>();
  for (const a of araliklar.values())
    for (let c = a.c1; c <= a.c2; c++) {
      const k = `${a.s}|${c}`;
      let l = sutunAralik.get(k);
      if (!l) sutunAralik.set(k, (l = []));
      l.push(a);
    }
  const kirli = new Uint8Array(formuller.length);
  const kuyruk: number[] = [];
  const kirlet = (i: number) => {
    if (!kirli[i]) {
      kirli[i] = 1;
      kuyruk.push(i);
    }
  };
  const atesle = (a: Aralik) => {
    if (!a.ateslendi) {
      a.ateslendi = true;
      a.kullanan.forEach(kirlet);
    }
  };
  indirect.forEach(kirlet);
  for (const a of araliklar.values()) {
    const g = GIRDI_BOLGELERI[sayfaAdi.get(a.s) ?? ""];
    if (!g) continue;
    const c1 = Math.max(a.c1, g[0]);
    const c2 = Math.min(a.c2, g[1]);
    dis: for (let c = c1; c <= c2; c++)
      for (let r = a.r1; r <= a.r2; r++)
        if (!fIndex.has(`${a.s}|${r}|${c}`)) {
          atesle(a);
          break dis;
        }
  }
  while (kuyruk.length) {
    const i = kuyruk.pop()!;
    const { s, r, c } = formuller[i];
    for (const a of sutunAralik.get(`${s}|${c}`) ?? []) if (!a.ateslendi && r >= a.r1 && r <= a.r2) atesle(a);
  }

  // Gerekli: hedef sayfaların öncülleri (geri yayılım)
  const sutunFormul = new Map<string, [number, number][]>();
  formuller.forEach(({ s, r, c }, i) => {
    const k = `${s}|${c}`;
    let l = sutunFormul.get(k);
    if (!l) sutunFormul.set(k, (l = []));
    l.push([r, i]);
  });
  for (const l of sutunFormul.values()) l.sort((a, b) => a[0] - b[0]);
  const hedef = new Set(HEDEF_SAYFALAR.map((ad) => idx.get(ad)).filter((x): x is number => x !== undefined));
  const gerekli = new Uint8Array(formuller.length);
  const q: number[] = [];
  const ekle = (i: number) => {
    if (!gerekli[i]) {
      gerekli[i] = 1;
      q.push(i);
    }
  };
  formuller.forEach((x, i) => hedef.has(x.s) && ekle(i));
  const tarandi = new Set<Aralik>();
  let indirectGerekli = false;
  while (q.length) {
    const i = q.pop()!;
    if (indirect.has(i) && !indirectGerekli) {
      indirectGerekli = true;
      log.push(`UYARI: hedef zincirinde INDIRECT var (${sayfaAdi.get(formuller[i].s)}); tüm formüller aktif bırakıldı.`);
      formuller.forEach((_, j) => ekle(j));
    }
    for (const a of araligi[i]) {
      if (tarandi.has(a)) continue;
      tarandi.add(a);
      for (let c = a.c1; c <= a.c2; c++) {
        const l = sutunFormul.get(`${a.s}|${c}`);
        if (!l) continue;
        let lo = 0;
        let hi = l.length;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (l[m][0] < a.r1) lo = m + 1;
          else hi = m;
        }
        for (let k = lo; k < l.length && l[k][0] <= a.r2; k++) ekle(l[k][1]);
      }
    }
  }

  const aktif = new Uint8Array(formuller.length);
  let aktifSay = 0;
  let gerekliSay = 0;
  for (let i = 0; i < formuller.length; i++) {
    gerekliSay += gerekli[i];
    if (gerekli[i] && kirli[i]) {
      aktif[i] = 1;
      aktifSay++;
    }
  }
  return { aktif, gerekli, aktifSay, gerekliSay };
}

function primGirdileri(model: Model, idx: SayfaIndeks): PrimSatir[] {
  const p = SAYFA.primHedef;
  const n = primSatirSayisi(model, idx);
  const out: PrimSatir[] = [];
  for (let r = PRIM.ilkSatir; r < PRIM.ilkSatir + n; r++) {
    const h = (c: number) => hucre(model, idx, p, r, c);
    const sirket = metin(h(PRIM.sirket));
    const kanal1 = metin(h(PRIM.kanal1));
    const kanal2 = metin(h(PRIM.kanal2));
    const tarifeGrubu = metin(h(PRIM.tarife));
    out.push({
      anahtar: [sirket, kanal1, kanal2, tarifeGrubu].join("|"),
      satir: r,
      sirket,
      kanal1,
      kanal2,
      tarifeGrubu,
      ys2026: sayi(h(PRIM.ys2026)) ?? 0,
      hedef2026: sayi(h(PRIM.hedef2026)),
      oncekiSurum: sayi(h(PRIM.oncekiSurum)),
      hesaplanan: sayi(h(PRIM.hesaplanan)) ?? 0,
      kullanilan: sayi(h(PRIM.kullanilan)) ?? 0,
      artis: sayi(h(PRIM.artis)),
      elle: sayi(h(PRIM.elle)),
    });
  }
  return out;
}

function parametreGirdileri(model: Model, idx: SayfaIndeks): ParametreSatir[] {
  const ps = idx.get(SAYFA.parametreler)!;
  const son = parametreSonSatir(model, idx);
  const out: ParametreSatir[] = [];
  let bolum = "";
  for (let r = PARAMETRE.ilkSatir; r <= son; r++) {
    const etiket = metin(model.getCellValue(ps, r, PARAMETRE.etiket));
    const deger = model.getCellValue(ps, r, PARAMETRE.deger);
    const formul = Boolean(model.getCellFormula(ps, r, PARAMETRE.deger));
    const aciklama = metin(model.getCellValue(ps, r, PARAMETRE.aciklama));
    if (!etiket) continue;
    if ((deger === null || deger === "") && /^\d+\.\s/.test(etiket)) {
      bolum = etiket;
      continue;
    }
    if (deger === null || deger === "") continue;
    out.push({ satir: r, bolum, etiket, deger, formul, aciklama });
  }
  return out;
}

function makroGirdileri(model: Model, idx: SayfaIndeks): MakroTablo {
  const s = SAYFA.makro;
  const basliklar: MakroTablo["basliklar"] = [];
  for (let c = MAKRO.ilkSutun; c <= MAKRO.sonSutun; c++) basliklar.push({ sutun: c, ad: metin(hucre(model, idx, s, MAKRO.baslikSatir, c)) });
  const satirlar: MakroTablo["satirlar"] = [];
  for (let r = MAKRO.ilkSatir; r <= MAKRO.sonSatir; r++) {
    const degerler: Record<number, number | null> = {};
    for (const b of basliklar) degerler[b.sutun] = sayi(hucre(model, idx, s, r, b.sutun));
    satirlar.push({ satir: r, ad: metin(hucre(model, idx, s, r, 1)), degerler });
  }
  return { basliklar, satirlar };
}

function giderVerisi(model: Model, idx: SayfaIndeks): GiderVeri {
  const s = SAYFA.gider;
  const basliklar: string[] = [];
  for (let c = 1; c <= GIDER.sutunSayisi; c++) basliklar.push(metin(hucre(model, idx, s, GIDER.baslikSatir, c)));
  const satirlar: HucreDeger[][] = [];
  for (let r = GIDER.ilkSatir; r <= GIDER.sonSatir; r++) {
    const satir: HucreDeger[] = [];
    for (let c = 1; c <= GIDER.sutunSayisi; c++) satir.push(hucre(model, idx, s, r, c));
    satirlar.push(satir);
  }
  while (satirlar.length && satirlar[satirlar.length - 1].every((v) => v === null || v === "")) satirlar.pop();
  return { basliklar, satirlar, kapasite: GIDER.sonSatir - GIDER.ilkSatir + 1 };
}

export function hazirlaModel(xlsx: Buffer, bilgi: { dosyaAdi: string; yukleyen: string | null; zorla?: boolean }): HazirlaSonuc {
  const log: string[] = [];
  const t0 = Date.now();
  const dir = mkdtempSync(join(tmpdir(), "butce-excel-"));
  const yol = join(dir, "model.xlsx");
  writeFileSync(yol, xlsx);
  let model: Model;
  try {
    model = Model.fromXlsx(yol, "en", "Europe/Istanbul", "en");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const idx = sayfaIndeksi(model);
  for (const ad of Object.values(SAYFA)) if (!idx.has(ad)) throw new Error(`Excel'de "${ad}" sayfası yok — bu dosya bütçe modülü şablonuna uymuyor.`);
  log.push(`Excel açıldı: ${idx.size} sayfa (${Date.now() - t0} ms)`);

  // 1) Formüller + Excel'in kayıtlı değerleri; desteklenmeyen kalıpları dönüştür
  const formuller: Formul[] = [];
  const excelDeger: HucreDeger[] = [];
  let donusturulen = 0;
  for (const [s, r, c] of model.getAllCells()) {
    const f = model.getCellFormula(s, r, c);
    if (!f) continue;
    excelDeger.push(model.getCellValue(s, r, c));
    const yeni = donustur(ortukKesisimiKaldir(f));
    if (yeni !== f) {
      model.setUserInput(s, r, c, yeni);
      donusturulen++;
    }
    formuller.push({ s, r, c, f: yeni });
  }
  log.push(`${formuller.length} formül, ${donusturulen} dönüştürüldü`);

  // 2) Tam hesaplama + Excel ile karşılaştırma
  let t = Date.now();
  model.evaluate();
  const tamHesapMs = Date.now() - t;
  log.push(`Tam hesaplama ${tamHesapMs} ms`);
  const sayfaAdi = new Map([...idx].map(([ad, i]) => [i, ad]));
  const dogrulama: Dogrulama = { formulSayisi: formuller.length, esit: 0, sayisalFark: 0, metinFark: 0, donusturulen, ornekler: [] };
  const tamDeger: HucreDeger[] = new Array(formuller.length);
  formuller.forEach(({ s, r, c, f }, i) => {
    const v = model.getCellValue(s, r, c);
    tamDeger[i] = v;
    const sonuc = degerEsit(excelDeger[i], v);
    if (sonuc === "esit") dogrulama.esit++;
    else {
      if (sonuc === "sayi") dogrulama.sayisalFark++;
      else dogrulama.metinFark++;
      if (dogrulama.ornekler.length < 40 && (sonuc === "sayi" || dogrulama.ornekler.length < 10))
        dogrulama.ornekler.push({ hucre: `${sayfaAdi.get(s)}!${kolonAdi(c)}${r}`, excel: String(excelDeger[i]).slice(0, 40), motor: String(v).slice(0, 40), formul: f.slice(0, 200) });
    }
  });
  log.push(`Doğrulama: ${dogrulama.esit}/${dogrulama.formulSayisi} eşit, sayısal fark ${dogrulama.sayisalFark}, metin fark ${dogrulama.metinFark}`);
  if (dogrulama.sayisalFark > 0 && !bilgi.zorla) {
    const e = new Error(`Motor ${dogrulama.sayisalFark} hücrede Excel'den farklı sonuç verdi; model yayına alınmadı.`);
    (e as Error & { dogrulama?: Dogrulama }).dogrulama = dogrulama;
    throw e;
  }

  // 3) Girdi şeması (tam hesaplanmış, henüz dondurulmamış modelden)
  const prim = primGirdileri(model, idx);
  const parametreler = parametreGirdileri(model, idx);
  const makro = makroGirdileri(model, idx);
  const gider = giderVerisi(model, idx);
  const toplamTl = gider.satirlar.reduce((a, s) => a + (typeof s[15] === "number" ? s[15] : 0), 0);

  // 4) Bağımlılık analizi + dondurma
  t = Date.now();
  const { aktif, gerekli, aktifSay, gerekliSay } = bagimlilikAnalizi(model, idx, formuller, log);
  let dondurulan = 0;
  formuller.forEach(({ s, r, c }, i) => {
    if (aktif[i]) return;
    const v = tamDeger[i];
    if (typeof v === "number") model.updateCellWithNumber(s, r, c, v);
    else if (typeof v === "boolean") model.updateCellWithBool(s, r, c, v);
    else model.updateCellWithText(s, r, c, v == null ? "" : String(v));
    dondurulan++;
  });
  log.push(`Bağımlılık: gerekli ${gerekliSay}, aktif ${aktifSay}, dondurulan ${dondurulan} (${Date.now() - t} ms)`);

  // 5) Hızlı hesaplama aynı sonucu vermeli
  t = Date.now();
  model.evaluate();
  const hizliHesapMs = Date.now() - t;
  let sapma = 0;
  formuller.forEach(({ s, r, c }, i) => {
    if (gerekli[i] && degerEsit(tamDeger[i], model.getCellValue(s, r, c)) !== "esit") sapma++;
  });
  log.push(`Hızlı hesaplama ${hizliHesapMs} ms, tam modelden sapma ${sapma}`);
  if (sapma > 0) throw new Error(`Dondurulmuş model ${sapma} hücrede tam modelden saptı; bağımlılık analizi hatalı.`);

  const baz = ciktiCikar(model, idx, hizliHesapMs);
  const bytes = Buffer.from(model.toBytes());
  const versiyon = `${new Date().toISOString().slice(0, 19)}-${createHash("sha1").update(xlsx).digest("hex").slice(0, 8)}`;
  log.push(`Model ${(bytes.length / 1e6).toFixed(1)} MB, toplam ${Date.now() - t0} ms`);

  const meta: ModelMeta = {
    versiyon,
    dosyaAdi: bilgi.dosyaAdi,
    yukleyen: bilgi.yukleyen,
    yuklemeIso: new Date().toISOString(),
    dogrulama,
    dondurma: { gerekli: gerekliSay, aktif: aktifSay, dondurulan, tamHesapMs, hizliHesapMs },
    girdiler: { prim, parametreler, makro, gider: { basliklar: gider.basliklar, satirSayisi: gider.satirlar.length, kapasite: gider.kapasite, toplamTl } },
    baz,
  };
  return { bytes, meta, gider, log };
}
