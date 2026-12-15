"use client";

import { useMemo, useState } from "react";
import type { Degisiklikler, HesapSonucu, PrimSatir } from "@/lib/butce/excelModel/types";
import { farkSinifi, mn, sayiOku, tl, yuzde } from "./format";

type Props = {
  prim: PrimSatir[];
  taslak: Degisiklikler;
  setTaslak: (f: (d: Degisiklikler) => Degisiklikler) => void;
  sonuc: HesapSonucu | null;
};

type Satir = PrimSatir & { yeniArtis: number | null; yeniElle: number | null; onizleme: number; degisti: boolean };

/** Excel: G = E × (1 + V), H = W doluysa W, değilse G */
const onizle = (ys: number, artis: number | null, elle: number | null) => (elle !== null ? elle : ys * (1 + (artis ?? 0)));

function SayiGirdi({ deger, yuzdeMi, onChange, degisti }: { deger: number | null; yuzdeMi?: boolean; onChange: (v: number | null) => void; degisti: boolean }) {
  const goster = deger === null ? "" : yuzdeMi ? String(+(deger * 100).toFixed(4)).replace(".", ",") : tl(deger);
  const [metin, setMetin] = useState<string | null>(null);
  return (
    <input
      value={metin ?? goster}
      onChange={(e) => setMetin(e.target.value)}
      onFocus={() => setMetin(goster)}
      onBlur={() => {
        if (metin !== null) {
          const n = sayiOku(metin);
          onChange(n === null ? null : yuzdeMi ? n / 100 : n);
        }
        setMetin(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      placeholder={yuzdeMi ? "%" : "TL"}
      className={`w-full rounded border px-1.5 py-0.5 text-right tabular-nums ${degisti ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
    />
  );
}

export default function PrimSekmesi({ prim, taslak, setTaslak, sonuc }: Props) {
  const [sirket, setSirket] = useState("");
  const [kanal, setKanal] = useState("");
  const [tarife, setTarife] = useState("");
  const [ara, setAra] = useState("");
  const [sifirlariGizle, setSifirlariGizle] = useState(true);
  const [topluArtis, setTopluArtis] = useState("");

  const satirlar: Satir[] = useMemo(
    () =>
      prim.map((p) => {
        const t = taslak.prim?.[p.anahtar];
        const yeniArtis = t && "artis" in t ? (t.artis ?? null) : p.artis;
        const yeniElle = t && "elle" in t ? (t.elle ?? null) : p.elle;
        return { ...p, yeniArtis, yeniElle, onizleme: onizle(p.ys2026, yeniArtis, yeniElle), degisti: yeniArtis !== p.artis || yeniElle !== p.elle };
      }),
    [prim, taslak.prim],
  );

  const secenek = (f: (p: PrimSatir) => string, on?: (p: PrimSatir) => boolean) => [...new Set(prim.filter(on ?? (() => true)).map(f))].sort((a, b) => a.localeCompare(b, "tr"));
  const sirketler = secenek((p) => p.sirket);
  const kanallar = secenek((p) => p.kanal1, (p) => !sirket || p.sirket === sirket);
  const tarifeler = secenek((p) => p.tarifeGrubu, (p) => !sirket || p.sirket === sirket);

  const q = ara.trim().toLocaleUpperCase("tr-TR");
  const filtreli = satirlar.filter(
    (s) =>
      (!sirket || s.sirket === sirket) &&
      (!kanal || s.kanal1 === kanal) &&
      (!tarife || s.tarifeGrubu === tarife) &&
      (!q || `${s.kanal1} ${s.kanal2} ${s.tarifeGrubu}`.toLocaleUpperCase("tr-TR").includes(q)) &&
      (!sifirlariGizle || s.ys2026 !== 0 || s.kullanilan !== 0 || s.degisti),
  );

  function guncelle(anahtar: string, alan: "artis" | "elle", v: number | null) {
    setTaslak((d) => {
      const p = prim.find((x) => x.anahtar === anahtar)!;
      const onceki = { ...(d.prim?.[anahtar] ?? {}) };
      if (v === p[alan]) delete onceki[alan];
      else onceki[alan] = v;
      const yeni = { ...(d.prim ?? {}) };
      if (Object.keys(onceki).length) yeni[anahtar] = onceki;
      else delete yeni[anahtar];
      return { ...d, prim: yeni };
    });
  }

  function topluUygula() {
    const n = sayiOku(topluArtis);
    if (n === null) return;
    const oran = n / 100;
    setTaslak((d) => {
      const yeni = { ...(d.prim ?? {}) };
      for (const s of filtreli) {
        const p = prim.find((x) => x.anahtar === s.anahtar)!;
        const o: { artis?: number | null; elle?: number | null } = { ...(yeni[s.anahtar] ?? {}) };
        if (oran === p.artis) delete o.artis;
        else o.artis = oran;
        if (p.elle !== null) o.elle = null;
        else delete o.elle;
        if (Object.keys(o).length) yeni[s.anahtar] = o;
        else delete yeni[s.anahtar];
      }
      return { ...d, prim: yeni };
    });
    setTopluArtis("");
  }

  function filtreliSifirla() {
    setTaslak((d) => {
      const yeni = { ...(d.prim ?? {}) };
      for (const s of filtreli) delete yeni[s.anahtar];
      return { ...d, prim: yeni };
    });
  }

  const toplam = (f: (s: Satir) => number) => filtreli.reduce((a, s) => a + f(s), 0);
  const tYs = toplam((s) => s.ys2026);
  const tHedef = toplam((s) => s.hedef2026 ?? 0);
  const tBaz = toplam((s) => s.kullanilan);
  const tOn = toplam((s) => s.onizleme);
  const tSonuc = sonuc ? toplam((s) => sonuc.prim[s.satir]?.kullanilan ?? 0) : null;

  const tarifeOzet = useMemo(() => {
    const m = new Map<string, { baz: number; on: number; ys: number }>();
    for (const s of satirlar) {
      if (sirket && s.sirket !== sirket) continue;
      const k = `${s.sirket} · ${s.tarifeGrubu}`;
      const x = m.get(k) ?? { baz: 0, on: 0, ys: 0 };
      x.baz += s.kullanilan;
      x.on += s.onizleme;
      x.ys += s.ys2026;
      m.set(k, x);
    }
    return [...m.entries()].filter(([, v]) => v.baz || v.on).sort((a, b) => b[1].on - a[1].on);
  }, [satirlar, sirket]);

  const sec = "rounded-md border border-slate-200 px-2 py-1 text-sm";
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
        <p className="text-slate-600">
          Excel&apos;deki gibi: <b>2027 Hedef = 2026 YS × (1 + artış %)</b>; <b>elle tutar</b> girilirse artışın yerine o kullanılır. Tarife grubuna toplu
          artış için tarife filtresini seçip &quot;filtrelenenlere uygula&quot;yı kullan. Önizleme anında güncellenir; GT/bilanço etkisi için üstteki{" "}
          <b>Hesapla</b>.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <select value={sirket} onChange={(e) => setSirket(e.target.value)} className={sec}>
            <option value="">Tüm şirketler</option>
            {sirketler.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select value={kanal} onChange={(e) => setKanal(e.target.value)} className={sec}>
            <option value="">Tüm kanallar</option>
            {kanallar.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select value={tarife} onChange={(e) => setTarife(e.target.value)} className={sec}>
            <option value="">Tüm tarife grupları</option>
            {tarifeler.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ara (kanal, tarife)" className={`${sec} w-44`} />
          <label className="flex items-center gap-1 text-xs text-slate-600">
            <input type="checkbox" checked={sifirlariGizle} onChange={(e) => setSifirlariGizle(e.target.checked)} />
            Sıfır satırları gizle
          </label>
          <div className="ml-auto flex items-end gap-2">
            <input value={topluArtis} onChange={(e) => setTopluArtis(e.target.value)} placeholder="Artış % (ör. 35)" className={`${sec} w-32`} />
            <button type="button" onClick={topluUygula} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
              Filtrelenen {filtreli.length} satıra uygula
            </button>
            <button type="button" onClick={filtreliSifirla} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs">
              Filtreleneni Excel&apos;e döndür
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
              <tr>
                {["Şirket", "Kanal 1", "Kanal 2", "Tarife grubu", "2026 YS", "2026 Hedef", "Excel artış", "Artış %", "Elle tutar (TL)", "2027 önizleme", "2027 Excel (baz)", "Fark", "2027 hesaplanan"].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-slate-200 px-2 py-1.5 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtreli.map((s) => {
                const f = s.onizleme - s.kullanilan;
                const h = sonuc?.prim[s.satir]?.kullanilan;
                return (
                  <tr key={s.anahtar} className={s.degisti ? "bg-amber-50/40" : "hover:bg-slate-50"}>
                    <td className="border-b border-slate-100 px-2 py-1">{s.sirket}</td>
                    <td className="border-b border-slate-100 px-2 py-1">{s.kanal1}</td>
                    <td className="border-b border-slate-100 px-2 py-1">{s.kanal2}</td>
                    <td className="border-b border-slate-100 px-2 py-1 font-medium">{s.tarifeGrubu}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums">{tl(s.ys2026)}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums text-slate-500">{tl(s.hedef2026)}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums text-slate-500">{s.elle !== null ? "elle" : yuzde(s.artis)}</td>
                    <td className="w-20 border-b border-slate-100 px-1 py-0.5">
                      <SayiGirdi deger={s.yeniArtis} yuzdeMi degisti={s.yeniArtis !== s.artis} onChange={(v) => guncelle(s.anahtar, "artis", v)} />
                    </td>
                    <td className="w-32 border-b border-slate-100 px-1 py-0.5">
                      <SayiGirdi deger={s.yeniElle} degisti={s.yeniElle !== s.elle} onChange={(v) => guncelle(s.anahtar, "elle", v)} />
                    </td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-medium tabular-nums">{tl(s.onizleme)}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums text-slate-500">{tl(s.kullanilan)}</td>
                    <td className={`border-b border-slate-100 px-2 py-1 text-right tabular-nums ${farkSinifi(f)}`}>{Math.abs(f) < 0.5 ? "·" : tl(f)}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums">
                      {h === undefined ? "" : <span className={Math.abs(h - s.onizleme) > 1 ? "text-amber-700" : ""} title={Math.abs(h - s.onizleme) > 1 ? "Hesapla'ya basılmadı" : ""}>{tl(h)}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 bg-slate-100 font-semibold">
              <tr>
                <td colSpan={4} className="px-2 py-1.5">
                  Filtre toplamı ({filtreli.length} satır)
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{tl(tYs)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{tl(tHedef)}</td>
                <td colSpan={3} className="px-2 py-1.5 text-right text-slate-500">
                  YS&apos;ye göre {yuzde(tYs ? tOn / tYs - 1 : null)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{tl(tOn)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{tl(tBaz)}</td>
                <td className={`px-2 py-1.5 text-right tabular-nums ${farkSinifi(tOn - tBaz)}`}>{tl(tOn - tBaz)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{tl(tSonuc)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-2 py-1.5 text-left">Tarife grubu (mn TL)</th>
                <th className="px-2 py-1.5 text-right">Baz</th>
                <th className="px-2 py-1.5 text-right">Önizleme</th>
                <th className="px-2 py-1.5 text-right">YS&apos;ye göre</th>
              </tr>
            </thead>
            <tbody>
              {tarifeOzet.map(([k, v]) => (
                <tr key={k} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="cursor-pointer px-2 py-1 text-slate-800 underline-offset-2 hover:underline" onClick={() => setTarife(k.split(" · ")[1])}>
                    {k}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-slate-500">{mn(v.baz)}</td>
                  <td className={`px-2 py-1 text-right tabular-nums ${Math.abs(v.on - v.baz) > 0.5 ? "font-semibold text-amber-800" : ""}`}>{mn(v.on)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{yuzde(v.ys ? v.on / v.ys - 1 : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
