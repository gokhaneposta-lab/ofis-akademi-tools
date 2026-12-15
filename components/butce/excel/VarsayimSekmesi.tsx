"use client";

import { useState } from "react";
import type { Degisiklikler, HesapSonucu, MakroTablo, ParametreSatir } from "@/lib/butce/excelModel/types";
import { sayiOku } from "./format";

type Props = {
  parametreler: ParametreSatir[];
  makro: MakroTablo;
  taslak: Degisiklikler;
  setTaslak: (f: (d: Degisiklikler) => Degisiklikler) => void;
  sonuc: HesapSonucu | null;
};

const ham = (v: number) => String(+v.toPrecision(12)).replace(".", ",");
const yorum = (v: number) =>
  Math.abs(v) > 0 && Math.abs(v) < 2 ? `%${(v * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}` : v.toLocaleString("tr-TR", { maximumFractionDigits: 4 });

function Girdi({ deger, baz, onChange }: { deger: number | null; baz: number | null; onChange: (v: number | null) => void }) {
  const [metin, setMetin] = useState<string | null>(null);
  const goster = deger === null ? "" : ham(deger);
  const degisti = deger !== baz;
  return (
    <input
      value={metin ?? goster}
      onFocus={() => setMetin(goster)}
      onChange={(e) => setMetin(e.target.value)}
      onBlur={() => {
        if (metin !== null) onChange(sayiOku(metin));
        setMetin(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={`w-28 rounded border px-1.5 py-0.5 text-right tabular-nums ${degisti ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
    />
  );
}

export default function VarsayimSekmesi({ parametreler, makro, taslak, setTaslak, sonuc }: Props) {
  const [sadeceGirdi, setSadeceGirdi] = useState(false);
  const bolumler = [...new Set(parametreler.map((p) => p.bolum))];

  function paramYaz(p: ParametreSatir, v: number | null) {
    setTaslak((d) => {
      const yeni = { ...(d.parametreler ?? {}) };
      if (v === null || v === p.deger) delete yeni[p.satir];
      else yeni[p.satir] = { etiket: p.etiket, deger: v };
      return { ...d, parametreler: yeni };
    });
  }

  function makroYaz(r: number, c: number, baz: number | null, v: number | null) {
    setTaslak((d) => {
      const yeni = { ...(d.makro ?? {}) };
      const k = `${r}|${c}`;
      if (v === null || v === baz) delete yeni[k];
      else yeni[k] = v;
      return { ...d, makro: yeni };
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600 shadow-sm">
        Excel&apos;in <b>Parametreler</b> sayfasındaki sarı girdi hücreleri ve <b>Ek-1 Makro</b> tablosu. Oranlar Excel&apos;deki gibi ondalık girilir (0,25 = %25).
        Formüllü parametreler kilitli; değerleri son hesaplamadan gelir.
        <label className="ml-3 inline-flex items-center gap-1 text-xs">
          <input type="checkbox" checked={sadeceGirdi} onChange={(e) => setSadeceGirdi(e.target.checked)} /> Sadece girdileri göster
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {bolumler.map((b) => {
          const liste = parametreler.filter((p) => p.bolum === b && (!sadeceGirdi || (!p.formul && typeof p.deger === "number")));
          if (!liste.length) return null;
          return (
            <div key={b} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <h3 className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">{b || "Genel"}</h3>
              <table className="min-w-full text-xs">
                <tbody>
                  {liste.map((p) => {
                    const t = taslak.parametreler?.[p.satir];
                    const sayisal = typeof p.deger === "number";
                    const deger = t ? t.deger : sayisal ? (p.deger as number) : null;
                    const formulDeger = sonuc?.parametreler[p.satir] ?? p.deger;
                    return (
                      <tr key={p.satir} className="border-t border-slate-50 align-top hover:bg-slate-50">
                        <td className="px-3 py-1.5">
                          <div className="font-medium text-slate-800">{p.etiket}</div>
                          {p.aciklama ? <div className="text-[11px] text-slate-500">{p.aciklama}</div> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right">
                          {p.formul ? (
                            <span className="tabular-nums text-slate-500" title="Formül — Excel'de hesaplanır">
                              {typeof formulDeger === "number" ? yorum(formulDeger) : String(formulDeger ?? "")} ƒ
                            </span>
                          ) : sayisal ? (
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-[11px] text-slate-400">{deger !== null ? yorum(deger) : ""}</span>
                              <Girdi deger={deger} baz={p.deger as number} onChange={(v) => paramYaz(p, v)} />
                            </div>
                          ) : (
                            <span className="text-slate-500">{String(p.deger ?? "")}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>

      <div className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <h3 className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">Ek-1 Makroekonomik varsayımlar (2027 aylık)</h3>
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="px-2 py-1.5 text-left">Ay</th>
              {makro.basliklar.map((b) => (
                <th key={b.sutun} className="px-2 py-1.5 text-right">
                  {b.ad}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {makro.satirlar.map((s) => (
              <tr key={s.satir} className="border-t border-slate-50">
                <td className="px-2 py-1 font-medium">{s.ad}</td>
                {makro.basliklar.map((b) => {
                  const baz = s.degerler[b.sutun] ?? null;
                  const k = `${s.satir}|${b.sutun}`;
                  const v = taslak.makro && k in taslak.makro ? (taslak.makro[k] ?? null) : baz;
                  return (
                    <td key={b.sutun} className="px-1 py-0.5 text-right">
                      <Girdi deger={v} baz={baz} onChange={(x) => makroYaz(s.satir, b.sutun, baz, x)} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
