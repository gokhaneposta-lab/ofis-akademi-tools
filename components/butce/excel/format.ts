import type { OzetMetrikler } from "@/lib/butce/excelModel/types";

export type Birim = "TL" | "bin" | "mn";
export const BIRIM_BOLEN: Record<Birim, number> = { TL: 1, bin: 1e3, mn: 1e6 };

const nf = (d: number) => new Intl.NumberFormat("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d });
const NF0 = nf(0);
const NF1 = nf(1);
const NF2 = nf(2);
const NF4 = nf(4);

/** Tablolarda: küçük değerler (oran/katsayı) ölçeklenmeden, tutarlar birime bölünerek gösterilir. */
export function tutar(v: number | null | undefined, birim: Birim = "TL"): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "";
  if (v === 0) return "–";
  if (Math.abs(v) < 10 && !Number.isInteger(v)) return NF4.format(v);
  const b = v / BIRIM_BOLEN[birim];
  return birim === "TL" ? NF0.format(b) : NF1.format(b);
}

export const tl = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "" : NF0.format(v));
export const mn = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "" : NF1.format(v / 1e6));
export const yuzde = (v: number | null | undefined, d = 1) =>
  v === null || v === undefined || !Number.isFinite(v) ? "" : `%${(d === 2 ? NF2 : NF1).format(v * 100)}`;

/** "1.234.567,89" / "1234567.89" / "%25" → sayı */
export function sayiOku(s: string): number | null {
  let t = s.trim().replace(/\s/g, "").replace(/^%/, "").replace(/%$/, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const OZET_ETIKET: Record<keyof OzetMetrikler, string> = {
  bsPrim2027: "BS prim 2027",
  bePrim2027: "BE prim 2027",
  bsTeknikKar2027: "BS teknik kâr",
  beTeknikKar2027: "BE teknik kâr",
  bsNetKar2027: "BS net kâr",
  beNetKar2027: "BE net kâr",
  konsolideNetKar2027: "Konsolide net kâr",
  bsOzsermaye2027: "BS özsermaye (12.2027)",
  beOzsermaye2027: "BE özsermaye (12.2027)",
  bsNakit2027: "BS nakit+yatırım (12.2027)",
  beNakit2027: "BE nakit+yatırım (12.2027)",
};

export const OZET_ANAHTARLAR = Object.keys(OZET_ETIKET) as (keyof OzetMetrikler)[];

export function farkSinifi(f: number): string {
  if (Math.abs(f) < 0.5) return "text-slate-400";
  return f > 0 ? "text-emerald-700" : "text-red-700";
}
