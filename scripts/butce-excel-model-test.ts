/**
 * Excel bütçe modeli uçtan uca testi (yerel; şirket verisi repoda değil):
 *   npx tsx scripts/butce-excel-model-test.ts data/butce/in/Butce_Modulu_v3.20.xlsx
 * 1) hazirlaModel: Excel ile hücre hücre doğrulama + dondurma
 * 2) hesapla: örnek değişikliklerle hızlı model
 * 3) Aynı değişiklikler dondurulmamış tam modelde → tüm çıktı tabloları birebir aynı olmalı
 */
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { Model } from "@ironcalc/nodejs";
import { hazirlaModel } from "../lib/butce/excelModel/hazirla";
import { hesapla } from "../lib/butce/excelModel/hesapla";
import { ciktiCikar, sayfaIndeksi } from "../lib/butce/excelModel/cikti";
import { donustur } from "../lib/butce/excelModel/donustur";
import type { Degisiklikler, HesapSonucu, Tablo } from "../lib/butce/excelModel/types";

const dosya = process.argv[2] ?? "data/butce/in/Butce_Modulu_v3.20.xlsx";
const xlsx = readFileSync(dosya);

let t = Date.now();
const { bytes, meta, gider, log } = hazirlaModel(xlsx, { dosyaAdi: dosya, yukleyen: "test" });
log.forEach((l) => console.log("  " + l));
console.log(`hazirla toplam ${Date.now() - t} ms; prim satırı ${meta.girdiler.prim.length}, parametre ${meta.girdiler.parametreler.length}, gider ${gider.satirlar.length}`);
console.log("baz özet:", meta.baz.ozet);

const ilkPrim = meta.girdiler.prim.find((p) => p.sirket === "BS" && p.ys2026 > 1e8)!;
const ikinciPrim = meta.girdiler.prim.find((p) => p.sirket === "BE" && p.ys2026 > 1e8)!;
const tufe = meta.girdiler.parametreler.find((p) => /^TÜFE/.test(p.etiket))!;
const getiri = meta.girdiler.parametreler.find((p) => /Yatırım getirisi 2027/.test(p.etiket) && !p.formul)!;
const giderDegisen = gider.satirlar.map((s, i) => ({ s, r: 3 + i })).filter((x) => typeof x.s[15] === "number" && (x.s[15] as number) > 1e6).slice(0, 5);

const d: Degisiklikler = {
  prim: { [ilkPrim.anahtar]: { artis: 0.6 }, [ikinciPrim.anahtar]: { elle: ikinciPrim.ys2026 * 2 } },
  parametreler: { [tufe.satir]: { etiket: tufe.etiket, deger: 0.33 }, [getiri.satir]: { etiket: getiri.etiket, deger: 0.35 } },
  makro: { "4|5": 0.36 },
  gider: { tutar: Object.fromEntries(giderDegisen.map((x) => [String(x.r), (x.s[15] as number) * 3])) },
  konsolideGt: { ay: 6, gosterim: "Aylık", yil: 2027 },
};
console.log("değişiklikler:", JSON.stringify(d).slice(0, 400));

t = Date.now();
const hizli = hesapla(bytes, meta, d, null);
console.log(`hızlı hesapla ${Date.now() - t} ms (motor ${hizli.sonuc.sureMs} ms), uyarılar: ${hizli.uyarilar.join("; ") || "-"}`);
console.log("hızlı özet:", hizli.sonuc.ozet);

// Tam model: dönüştür + aynı değişiklikler
const dir = mkdtempSync(join(tmpdir(), "butce-test-"));
writeFileSync(join(dir, "m.xlsx"), xlsx);
const tam = Model.fromXlsx(join(dir, "m.xlsx"), "en", "Europe/Istanbul", "en");
rmSync(dir, { recursive: true, force: true });
for (const [s, r, c] of tam.getAllCells()) {
  const f = tam.getCellFormula(s, r, c);
  if (!f) continue;
  const y = donustur(f.replace(/@(?=[A-Za-z_'$\u00C0-\u024F])/g, ""));
  if (y !== f) tam.setUserInput(s, r, c, y);
}
const tamBytes = tam.toBytes();
const tamMeta = { ...meta };
t = Date.now();
const tamSonuc = hesapla(tamBytes, tamMeta, d, null);
console.log(`tam model hesapla ${Date.now() - t} ms`);

function karsilastir(ad: string, a: Tablo, b: Tablo): number {
  let fark = 0;
  a.satirlar.forEach((s, i) => {
    s.degerler.forEach((v, j) => {
      const w = b.satirlar[i]?.degerler[j] ?? null;
      const esit = v === w || (v !== null && w !== null && Math.abs(v - w) <= Math.max(1e-6, Math.abs(w) * 1e-9));
      if (!esit) {
        if (fark < 5) console.log(`   FARK ${ad} ${s.kod} ${s.ad} [${a.kolonlar[j]}] hızlı=${v} tam=${w}`);
        fark++;
      }
    });
  });
  return fark;
}
const tablolar = (x: HesapSonucu): [string, Tablo][] => [
  ["GT BS", x.gt.BS],
  ["GT BE", x.gt.BE],
  ["Bilanço BS", x.bilanco.BS],
  ["Bilanço BE", x.bilanco.BE],
  ["Bilanço konsolide", x.bilanco.konsolide],
  ["Nakit BS", x.nakit.BS],
  ["Nakit BE", x.nakit.BE],
  ["Nakit konsolide", x.nakit["KONSOLİDE"]],
  ["Konsolide GT", x.konsolideGt],
];
let toplamFark = 0;
const ta = tablolar(hizli.sonuc);
const tb = tablolar(tamSonuc.sonuc);
ta.forEach(([ad, tab], i) => {
  const f = karsilastir(ad, tab, tb[i][1]);
  toplamFark += f;
  console.log(`  ${ad.padEnd(20)} ${tab.satirlar.length} satır × ${tab.kolonlar.length} kolon, fark ${f}`);
});
const ozetFark = Object.entries(hizli.sonuc.ozet).filter(([k, v]) => Math.abs(v - (tamSonuc.sonuc.ozet as Record<string, number>)[k]) > 1e-3);
console.log(ozetFark.length ? `ÖZET FARKI: ${JSON.stringify(ozetFark)}` : "özet metrikler aynı");
const primFark = Object.entries(hizli.sonuc.prim).filter(([r, v]) => Math.abs(v.kullanilan - tamSonuc.sonuc.prim[Number(r)].kullanilan) > 1e-3);
console.log(`prim farkı ${primFark.length}; değişen BS satırı ${ilkPrim.tarifeGrubu}: ${ilkPrim.kullanilan.toFixed(0)} → ${hizli.sonuc.prim[ilkPrim.satir].kullanilan.toFixed(0)}`);
void ciktiCikar;
void sayfaIndeksi;
console.log(toplamFark === 0 && !ozetFark.length && !primFark.length ? "\nSONUÇ: hızlı model = tam model ✓" : `\nSONUÇ: ${toplamFark} fark ✗`);
process.exit(toplamFark === 0 && !ozetFark.length && !primFark.length ? 0 : 1);
