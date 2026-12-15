import * as XLSX from "xlsx";
import { GIDER } from "./sema";
import type { GiderVeri, HucreDeger } from "./types";

const norm = (s: unknown) =>
  String(s ?? "")
    .toLocaleUpperCase("tr-TR")
    .replace(/[\s_]+/g, "")
    .trim();

/**
 * Gider listesi Excel'ini (Gider_Bütçe sayfası ya da aynı başlıklara sahip herhangi bir sayfa) okur.
 * Kolonlar başlık adına göre modeldeki A..S sırasına eşlenir; başlık bulunamazsa A..S konumsal alınır.
 */
export function giderExcelOku(buf: Buffer, bazBasliklar: string[], kapasite: number): { veri: GiderVeri; sayfa: string; eslesmeyenBaslik: string[] } {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: false, dense: true });
  const bazNorm = bazBasliklar.map(norm);
  const anahtar = [norm("HESAP_NO"), norm("Bütçe TL")];

  const adaylar = [...wb.SheetNames].sort((a, b) => Number(b === "Gider_Bütçe") - Number(a === "Gider_Bütçe"));
  for (const ad of adaylar) {
    const satirlar = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[ad], { header: 1, raw: true, blankrows: true, defval: null });
    const baslikIdx = satirlar.slice(0, 15).findIndex((r) => {
      const n = (r ?? []).map(norm);
      return anahtar.every((k) => n.includes(k));
    });
    if (baslikIdx < 0) continue;

    const baslik = (satirlar[baslikIdx] ?? []).map(norm);
    const eslesmeyenBaslik: string[] = [];
    const kaynak = bazNorm.map((b, i) => {
      const j = baslik.indexOf(b);
      if (j < 0) eslesmeyenBaslik.push(bazBasliklar[i]);
      return j;
    });

    const veri: HucreDeger[][] = [];
    for (const r of satirlar.slice(baslikIdx + 1)) {
      const satir: HucreDeger[] = kaynak.map((j) => {
        if (j < 0) return null;
        const v = (r ?? [])[j];
        if (v === undefined || v === null || v === "") return null;
        if (typeof v === "number" || typeof v === "boolean") return v;
        return String(v);
      });
      veri.push(satir);
    }
    while (veri.length && veri[veri.length - 1].every((v) => v === null)) veri.pop();
    if (!veri.length) throw new Error(`"${ad}" sayfasında başlık bulundu ama veri satırı yok.`);
    if (veri.length > kapasite) throw new Error(`Gider listesi ${veri.length} satır; model en fazla ${kapasite} satır alıyor (Excel'deki formül alanı ${GIDER.ilkSatir}-${GIDER.sonSatir}).`);
    return { veri: { basliklar: bazBasliklar, satirlar: veri, kapasite }, sayfa: ad, eslesmeyenBaslik };
  }
  throw new Error('Dosyada "HESAP_NO" ve "Bütçe TL" başlıklarını içeren bir sayfa bulunamadı (ilk 15 satıra bakıldı).');
}

export function giderToplamTl(v: GiderVeri): number {
  const p = 15;
  return v.satirlar.reduce((t, r) => t + (typeof r[p] === "number" ? (r[p] as number) : 0), 0);
}
