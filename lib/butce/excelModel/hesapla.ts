import { Model } from "@ironcalc/nodejs";
import { ciktiCikar, sayfaIndeksi } from "./cikti";
import { GIDER, KONSOLIDE_GT, PARAMETRE, PRIM, SAYFA } from "./sema";
import type { Degisiklikler, GiderVeri, HesapSonucu, HucreDeger, ModelMeta } from "./types";

/** Bütçe TL sütunu (P) */
export const GIDER_TUTAR_SUTUNU = 16;

function yaz(model: Model, s: number, r: number, c: number, v: HucreDeger) {
  if (v === null || v === "") model.clearCellContents(s, r, c);
  else if (typeof v === "number") model.updateCellWithNumber(s, r, c, v);
  else if (typeof v === "boolean") model.updateCellWithBool(s, r, c, v);
  else model.updateCellWithText(s, r, c, v);
}

const sayiMi = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function hesapla(
  bytes: Uint8Array,
  meta: ModelMeta,
  d: Degisiklikler,
  giderImport: GiderVeri | null,
): { sonuc: HesapSonucu; uyarilar: string[] } {
  const model = Model.fromBytes(bytes);
  const idx = sayfaIndeksi(model);
  const uyarilar: string[] = [];

  const ph = idx.get(SAYFA.primHedef)!;
  for (const p of meta.girdiler.prim) {
    const x = d.prim?.[p.anahtar];
    if (!x) continue;
    if (x.artis !== undefined) yaz(model, ph, p.satir, PRIM.artis, sayiMi(x.artis) ? x.artis : null);
    if (x.elle !== undefined) yaz(model, ph, p.satir, PRIM.elle, sayiMi(x.elle) ? x.elle : null);
  }
  const bilinen = new Set(meta.girdiler.prim.map((p) => p.anahtar));
  const eslesmeyen = Object.keys(d.prim ?? {}).filter((k) => !bilinen.has(k));
  if (eslesmeyen.length) uyarilar.push(`${eslesmeyen.length} prim satırı bu model sürümünde yok (atlandı): ${eslesmeyen.slice(0, 3).join(", ")}`);

  const ps = idx.get(SAYFA.parametreler)!;
  for (const [satirStr, x] of Object.entries(d.parametreler ?? {})) {
    const satir = Number(satirStr);
    const p = meta.girdiler.parametreler.find((q) => q.satir === satir);
    if (!p || p.formul || p.etiket !== x.etiket) {
      uyarilar.push(`Parametre "${x.etiket}" bu model sürümünde bulunamadı (atlandı).`);
      continue;
    }
    if (sayiMi(x.deger)) yaz(model, ps, satir, PARAMETRE.deger, x.deger);
  }

  const mk = idx.get(SAYFA.makro)!;
  for (const [k, v] of Object.entries(d.makro ?? {})) {
    const [r, c] = k.split("|").map(Number);
    if (sayiMi(v) && r > 0 && c > 0) yaz(model, mk, r, c, v);
  }

  const gs = idx.get(SAYFA.gider)!;
  if (giderImport) {
    if (giderImport.satirlar.length > giderImport.kapasite) throw new Error(`Gider listesi ${giderImport.satirlar.length} satır; model en fazla ${giderImport.kapasite} satır alıyor.`);
    for (let i = 0; i < giderImport.kapasite; i++) {
      const satir = giderImport.satirlar[i];
      for (let c = 1; c <= GIDER.sutunSayisi; c++) yaz(model, gs, GIDER.ilkSatir + i, c, satir ? (satir[c - 1] ?? null) : null);
    }
  }
  for (const [satirStr, v] of Object.entries(d.gider?.tutar ?? {})) {
    const r = Number(satirStr);
    if (sayiMi(v) && r >= GIDER.ilkSatir && r <= GIDER.sonSatir) yaz(model, gs, r, GIDER_TUTAR_SUTUNU, v);
  }

  const kg = idx.get(SAYFA.konsolideGt)!;
  const sec = d.konsolideGt;
  if (sec?.ay && sec.ay >= 1 && sec.ay <= 12) yaz(model, kg, ...KONSOLIDE_GT.secimAy, sec.ay);
  if (sec?.gosterim) yaz(model, kg, ...KONSOLIDE_GT.secimGosterim, sec.gosterim);
  if (sec?.yil === 2026 || sec?.yil === 2027) yaz(model, kg, ...KONSOLIDE_GT.secimYil, sec.yil);

  const t = Date.now();
  model.evaluate();
  return { sonuc: ciktiCikar(model, idx, Date.now() - t), uyarilar };
}
