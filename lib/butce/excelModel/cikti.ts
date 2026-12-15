import type { Model } from "@ironcalc/nodejs";
import { BILANCO, GT, KONSOLIDE_BILANCO, KONSOLIDE_GT, NAKIT, PRIM, PARAMETRE, SAYFA } from "./sema";
import type { HesapSonucu, HucreDeger, NakitSirket, OzetMetrikler, Tablo } from "./types";

export type SayfaIndeks = Map<string, number>;

export function sayfaIndeksi(model: Model): SayfaIndeks {
  return new Map(model.getWorksheetsProperties().map((p, i) => [p.name, i]));
}

export function hucre(model: Model, idx: SayfaIndeks, sayfa: string, satir: number, sutun: number): HucreDeger {
  const si = idx.get(sayfa);
  if (si === undefined) throw new Error(`Sayfa bulunamadı: ${sayfa}`);
  return model.getCellValue(si, satir, sutun);
}

const sayi = (v: HucreDeger): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const metin = (v: HucreDeger): string => (v === null || v === undefined ? "" : String(v).trim());
const anahtarMetin = (s: string) => s.toLocaleUpperCase("tr-TR").replace(/\s+/g, " ").trim();

function kalemTablosu(
  model: Model,
  idx: SayfaIndeks,
  sayfa: string,
  baslik: string,
  d: { baslikSatir: number; ilkSatir: number; sonSatir: number; ilkSutun: number; sonSutun: number },
): Tablo {
  const kolonlar: string[] = [];
  for (let c = d.ilkSutun; c <= d.sonSutun; c++) kolonlar.push(metin(hucre(model, idx, sayfa, d.baslikSatir, c)));
  const satirlar: Tablo["satirlar"] = [];
  for (let r = d.ilkSatir; r <= d.sonSatir; r++) {
    const kod = metin(hucre(model, idx, sayfa, r, 1));
    const ad = metin(hucre(model, idx, sayfa, r, 2));
    if (!kod && !ad) continue;
    const degerler: (number | null)[] = [];
    for (let c = d.ilkSutun; c <= d.sonSutun; c++) degerler.push(sayi(hucre(model, idx, sayfa, r, c)));
    const toplam = !kod || ad === ad.toLocaleUpperCase("tr-TR");
    satirlar.push({ kod, ad, degerler, toplam: toplam && degerler.some((v) => v !== null) });
  }
  return { baslik, kolonlar, satirlar };
}

function gtTablosu(model: Model, idx: SayfaIndeks, sayfa: string, baslik: string): Tablo {
  return kalemTablosu(model, idx, sayfa, baslik, { ...GT, sonSatir: GT.sonSatir[sayfa] });
}

function bilancoTablosu(model: Model, idx: SayfaIndeks, sayfa: string, baslik: string): Tablo {
  return kalemTablosu(model, idx, sayfa, baslik, { ...BILANCO, sonSatir: BILANCO.sonSatir[sayfa] });
}

/** Konsolide = BS + BE, hesap kodu (yoksa hesap adı) eşleşmesiyle; tüm dönemler için. */
function konsolideBilanco(model: Model, idx: SayfaIndeks, bs: Tablo, be: Tablo): Tablo {
  const indeks = (t: Tablo) => {
    const m = new Map<string, (number | null)[]>();
    for (const s of t.satirlar) m.set(s.kod ? `K:${s.kod}` : `A:${anahtarMetin(s.ad)}`, s.degerler);
    return m;
  };
  const ib = indeks(bs);
  const ie = indeks(be);
  const satirlar: Tablo["satirlar"] = [];
  for (let r = KONSOLIDE_BILANCO.ilkSatir; r <= KONSOLIDE_BILANCO.sonSatir; r++) {
    const kod = metin(hucre(model, idx, SAYFA.konsolideBilanco, r, 1));
    const ad = metin(hucre(model, idx, SAYFA.konsolideBilanco, r, 2));
    if (!kod && !ad) continue;
    if (/^kontrol/i.test(ad)) continue;
    const anahtar = kod ? `K:${kod}` : `A:${anahtarMetin(ad)}`;
    const a = ib.get(anahtar);
    const b = ie.get(anahtar);
    if (!a && !b) continue;
    const degerler = bs.kolonlar.map((_, i) => {
      const x = a?.[i] ?? null;
      const y = b?.[i] ?? null;
      return x === null && y === null ? null : (x ?? 0) + (y ?? 0);
    });
    satirlar.push({ kod, ad, degerler, toplam: !kod });
  }
  return { baslik: "Konsolide Bilanço (BS + BE, eliminasyonsuz)", kolonlar: bs.kolonlar, satirlar };
}

function nakitTablosu(model: Model, idx: SayfaIndeks, sirket: NakitSirket): Tablo {
  const bas = NAKIT.bloklar[sirket];
  const kolonlar = [...Array.from({ length: 12 }, (_, i) => `${String(i + 1).padStart(2, "0")}.2027`), "Toplam"];
  const satirlar: Tablo["satirlar"] = [];
  for (let c = NAKIT.ilkSutun; c <= NAKIT.sonSutun; c++) {
    const ad = metin(hucre(model, idx, SAYFA.nakitOzet, NAKIT.baslikSatir, c));
    if (!ad) continue;
    const degerler: (number | null)[] = [];
    for (let k = 0; k <= 12; k++) degerler.push(sayi(hucre(model, idx, SAYFA.nakitOzet, bas + k, c)));
    satirlar.push({ kod: "", ad, degerler, toplam: ad === ad.toLocaleUpperCase("tr-TR") });
  }
  return { baslik: `Nakit akış — ${sirket}`, kolonlar, satirlar };
}

function konsolideGt(model: Model, idx: SayfaIndeks): HesapSonucu["konsolideGt"] {
  const s = SAYFA.konsolideGt;
  const kolonlar: string[] = [];
  for (let c = KONSOLIDE_GT.ilkSutun; c <= KONSOLIDE_GT.sonSutun; c++) kolonlar.push(metin(hucre(model, idx, s, KONSOLIDE_GT.baslikSatir, c)));
  const satirlar: Tablo["satirlar"] = [];
  for (let r = KONSOLIDE_GT.ilkSatir; r <= KONSOLIDE_GT.sonSatir; r++) {
    const kod = metin(hucre(model, idx, s, r, 2));
    const ad = metin(hucre(model, idx, s, r, 3));
    if (!ad) continue;
    const degerler: (number | null)[] = [];
    for (let c = KONSOLIDE_GT.ilkSutun; c <= KONSOLIDE_GT.sonSutun; c++) degerler.push(sayi(hucre(model, idx, s, r, c)));
    satirlar.push({ kod, ad: ad.replace(/^\s+/, "  "), degerler, toplam: ad === ad.toLocaleUpperCase("tr-TR") });
  }
  return {
    baslik: "Konsolide GT — ana branşlar",
    kolonlar,
    satirlar,
    secim: {
      ay: sayi(hucre(model, idx, s, ...KONSOLIDE_GT.secimAy)) ?? 12,
      gosterim: metin(hucre(model, idx, s, ...KONSOLIDE_GT.secimGosterim)) || "Kümülatif",
      yil: sayi(hucre(model, idx, s, ...KONSOLIDE_GT.secimYil)) ?? 2027,
    },
  };
}

function satirDegeri(t: Tablo, eslesme: (s: Tablo["satirlar"][number]) => boolean, kolon: number): number {
  const s = t.satirlar.find(eslesme);
  return s?.degerler[kolon] ?? 0;
}

function ozetHesapla(gt: HesapSonucu["gt"], bilanco: HesapSonucu["bilanco"], prim: { bs: number; be: number }): OzetMetrikler {
  const son = (t: Tablo) => t.kolonlar.length - 1;
  const netKar = (t: Tablo) => satirDegeri(t, (s) => s.kod === "692", son(t));
  const teknik = (t: Tablo) => satirDegeri(t, (s) => !s.kod && /^TEKNİK KÂR/.test(s.ad), son(t));
  const ozsermaye = (t: Tablo) => satirDegeri(t, (s) => /ÖZSERMAYE/.test(s.ad) && !s.kod, son(t));
  const nakit = (t: Tablo) => ["102", "111", "112"].reduce((a, k) => a + satirDegeri(t, (s) => s.kod === k, son(t)), 0);
  return {
    bsPrim2027: prim.bs,
    bePrim2027: prim.be,
    bsNetKar2027: netKar(gt.BS),
    beNetKar2027: netKar(gt.BE),
    konsolideNetKar2027: netKar(gt.BS) + netKar(gt.BE),
    bsOzsermaye2027: ozsermaye(bilanco.BS),
    beOzsermaye2027: ozsermaye(bilanco.BE),
    bsNakit2027: nakit(bilanco.BS),
    beNakit2027: nakit(bilanco.BE),
    bsTeknikKar2027: teknik(gt.BS),
    beTeknikKar2027: teknik(gt.BE),
  };
}

export function primSatirSayisi(model: Model, idx: SayfaIndeks): number {
  let r = PRIM.ilkSatir;
  while (metin(hucre(model, idx, SAYFA.primHedef, r, PRIM.sirket)) && metin(hucre(model, idx, SAYFA.primHedef, r, PRIM.tarife))) r++;
  return r - PRIM.ilkSatir;
}

export function parametreSonSatir(model: Model, idx: SayfaIndeks): number {
  const si = idx.get(SAYFA.parametreler)!;
  return model.getSheetDimensions(si)[1];
}

export function ciktiCikar(model: Model, idx: SayfaIndeks, sureMs: number): HesapSonucu {
  const gt = { BS: gtTablosu(model, idx, SAYFA.sGt, "Bereket Sigorta — Gelir Tablosu"), BE: gtTablosu(model, idx, SAYFA.eGt, "Bereket Hayat ve Emeklilik — Gelir Tablosu") };
  const bsB = bilancoTablosu(model, idx, SAYFA.sBilanco, "Bereket Sigorta — Bilanço");
  const beB = bilancoTablosu(model, idx, SAYFA.eBilanco, "Bereket Hayat ve Emeklilik — Bilanço");
  const bilanco = { BS: bsB, BE: beB, konsolide: konsolideBilanco(model, idx, bsB, beB) };

  const prim: HesapSonucu["prim"] = {};
  const n = primSatirSayisi(model, idx);
  let primBs = 0;
  let primBe = 0;
  for (let r = PRIM.ilkSatir; r < PRIM.ilkSatir + n; r++) {
    const kullanilan = sayi(hucre(model, idx, SAYFA.primHedef, r, PRIM.kullanilan)) ?? 0;
    prim[r] = { hesaplanan: sayi(hucre(model, idx, SAYFA.primHedef, r, PRIM.hesaplanan)) ?? 0, kullanilan };
    const sirket = metin(hucre(model, idx, SAYFA.primHedef, r, PRIM.sirket));
    if (sirket === "BE") primBe += kullanilan;
    else primBs += kullanilan;
  }

  const parametreler: HesapSonucu["parametreler"] = {};
  const sonP = parametreSonSatir(model, idx);
  const ps = idx.get(SAYFA.parametreler)!;
  for (let r = PARAMETRE.ilkSatir; r <= sonP; r++) {
    if (model.getCellFormula(ps, r, PARAMETRE.deger)) parametreler[r] = model.getCellValue(ps, r, PARAMETRE.deger);
  }

  return {
    sureMs,
    gt,
    bilanco,
    nakit: { BS: nakitTablosu(model, idx, "BS"), BE: nakitTablosu(model, idx, "BE"), "KONSOLİDE": nakitTablosu(model, idx, "KONSOLİDE") },
    konsolideGt: konsolideGt(model, idx),
    prim,
    parametreler,
    ozet: ozetHesapla(gt, bilanco, { bs: primBs, be: primBe }),
  };
}
