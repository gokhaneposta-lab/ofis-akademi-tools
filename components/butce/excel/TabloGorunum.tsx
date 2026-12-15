"use client";

import { useState } from "react";
import type { Tablo } from "@/lib/butce/excelModel/types";
import { type Birim, farkSinifi, tutar } from "./format";

type Props = { tablo: Tablo; baz?: Tablo | null; birim: Birim };

/** Excel çıktı tablosu; baz verilirse "Fark" görünümüyle senaryo etkisini gösterir. */
export default function TabloGorunum({ tablo, baz, birim }: Props) {
  const [gorunum, setGorunum] = useState<"deger" | "fark">("deger");
  const [sadeceDegisen, setSadeceDegisen] = useState(false);

  const fark = (i: number, j: number) => {
    const v = tablo.satirlar[i]?.degerler[j] ?? 0;
    const b = baz?.satirlar[i]?.degerler[j] ?? 0;
    return (v ?? 0) - (b ?? 0);
  };
  const satirDegisti = (i: number) => tablo.satirlar[i].degerler.some((_, j) => Math.abs(fark(i, j)) >= 0.5);
  const degisenSayisi = baz ? tablo.satirlar.filter((_, i) => satirDegisti(i)).length : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        <h3 className="text-sm font-semibold text-slate-900">{tablo.baslik}</h3>
        {baz ? (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500">{degisenSayisi} satır bazdan farklı</span>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={sadeceDegisen} onChange={(e) => setSadeceDegisen(e.target.checked)} />
              Sadece değişenler
            </label>
            <div className="flex overflow-hidden rounded-md border border-slate-200">
              {(["deger", "fark"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGorunum(g)}
                  className={`px-2 py-1 ${gorunum === g ? "bg-slate-900 text-white" : "bg-white text-slate-600"}`}
                >
                  {g === "deger" ? "Değer" : "Fark (senaryo − baz)"}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="max-h-[70vh] overflow-auto">
        <table className="min-w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-20 bg-slate-50">
            <tr>
              <th className="sticky left-0 z-30 min-w-[260px] border-b border-slate-200 bg-slate-50 px-2 py-1.5 text-left font-semibold text-slate-700">
                Kalem
              </th>
              {tablo.kolonlar.map((k) => (
                <th key={k} className="whitespace-nowrap border-b border-slate-200 px-2 py-1.5 text-right font-semibold text-slate-700">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tablo.satirlar.map((s, i) => {
              if (sadeceDegisen && baz && !satirDegisti(i)) return null;
              const vurgu = s.toplam ? "bg-slate-50 font-semibold" : "";
              return (
                <tr key={`${s.kod}-${i}`} className={`hover:bg-amber-50 ${vurgu}`}>
                  <td className={`sticky left-0 z-10 border-b border-slate-100 px-2 py-1 ${s.toplam ? "bg-slate-50" : "bg-white"}`}>
                    {s.kod ? <span className="mr-1 font-mono text-[10px] text-slate-400">{s.kod}</span> : null}
                    {s.ad}
                  </td>
                  {s.degerler.map((v, j) => {
                    if (gorunum === "fark" && baz) {
                      const f = fark(i, j);
                      return (
                        <td key={j} className={`whitespace-nowrap border-b border-slate-100 px-2 py-1 text-right tabular-nums ${farkSinifi(f)}`}>
                          {Math.abs(f) < 0.5 ? "·" : tutar(f, birim)}
                        </td>
                      );
                    }
                    const degisti = baz && Math.abs(fark(i, j)) >= 0.5;
                    return (
                      <td
                        key={j}
                        className={`whitespace-nowrap border-b border-slate-100 px-2 py-1 text-right tabular-nums ${degisti ? "bg-amber-50 text-amber-900" : ""}`}
                      >
                        {tutar(v, birim)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
