"use client";

import { useEffect, useMemo, useState } from "react";
import type { Degisiklikler, GiderVeri, HucreDeger } from "@/lib/butce/excelModel/types";
import { dosyaYukle } from "./yukle";
import { farkSinifi, mn, sayiOku, tl } from "./format";

type Props = {
  versiyon: string;
  taslak: Degisiklikler;
  setTaslak: (f: (d: Degisiklikler) => Degisiklikler) => void;
  blob: boolean;
};

const P = 15;
const SAYFA_BOYU = 200;
const metin = (v: HucreDeger) => (v === null || v === undefined ? "" : String(v));
const sayi = (v: HucreDeger) => (typeof v === "number" ? v : 0);

function TutarGirdi({ deger, baz, onChange }: { deger: number; baz: number; onChange: (v: number | null) => void }) {
  const [m, setM] = useState<string | null>(null);
  return (
    <input
      value={m ?? tl(deger)}
      onFocus={() => setM(tl(deger))}
      onChange={(e) => setM(e.target.value)}
      onBlur={() => {
        if (m !== null) onChange(sayiOku(m));
        setM(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={`w-28 rounded border px-1.5 py-0.5 text-right tabular-nums ${deger !== baz ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
    />
  );
}

export default function GiderSekmesi({ versiyon, taslak, setTaslak, blob }: Props) {
  const importId = taslak.gider?.importAnahtari ?? null;
  const [veri, setVeri] = useState<{ kaynak: string; v: GiderVeri } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [f, setF] = useState({ sirket: "", grup: "", anaGrup: "", ay: "", ara: "" });
  const [sayfa, setSayfa] = useState(0);
  const [sadeceDegisen, setSadeceDegisen] = useState(false);

  const kaynak = `${versiyon}|${importId ?? "baz"}`;
  useEffect(() => {
    if (veri?.kaynak === kaynak) return;
    let iptal = false;
    setHata(null);
    fetch(`/api/butce/excel/gider${importId ? `?import=${importId}` : ""}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
        if (!iptal) setVeri({ kaynak, v: j.veri });
      })
      .catch((e) => !iptal && setHata(e.message));
    return () => {
      iptal = true;
    };
  }, [kaynak, importId, veri?.kaynak]);

  const tutarlar = useMemo(() => taslak.gider?.tutar ?? {}, [taslak.gider?.tutar]);
  const satirlar = useMemo(
    () =>
      (veri?.v.satirlar ?? []).map((s, i) => {
        const r = 3 + i;
        const baz = sayi(s[P]);
        const yeni = String(r) in tutarlar ? tutarlar[String(r)] : baz;
        return { s, r, baz, yeni };
      }),
    [veri, tutarlar],
  );
  const dolu = satirlar.filter((x) => x.s.some((v) => v !== null && v !== ""));

  const secenek = (i: number) => [...new Set(dolu.map((x) => metin(x.s[i])).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const q = f.ara.trim().toLocaleUpperCase("tr-TR");
  const filtreli = dolu.filter(
    (x) =>
      (!f.sirket || metin(x.s[2]) === f.sirket) &&
      (!f.grup || metin(x.s[3]) === f.grup) &&
      (!f.anaGrup || metin(x.s[6]) === f.anaGrup) &&
      (!f.ay || metin(x.s[8]) === f.ay) &&
      (!sadeceDegisen || x.yeni !== x.baz) &&
      (!q || [0, 4, 5, 7, 16, 17].some((i) => metin(x.s[i]).toLocaleUpperCase("tr-TR").includes(q))),
  );
  const gorunen = filtreli.slice(sayfa * SAYFA_BOYU, (sayfa + 1) * SAYFA_BOYU);
  const tBaz = filtreli.reduce((a, x) => a + x.baz, 0);
  const tYeni = filtreli.reduce((a, x) => a + x.yeni, 0);

  const grupOzet = useMemo(() => {
    const m = new Map<string, { baz: number; yeni: number }>();
    for (const x of dolu) {
      const k = `${metin(x.s[2])} · ${metin(x.s[3])}`;
      const o = m.get(k) ?? { baz: 0, yeni: 0 };
      o.baz += x.baz;
      o.yeni += x.yeni;
      m.set(k, o);
    }
    return [...m.entries()].sort((a, b) => b[1].yeni - a[1].yeni);
  }, [dolu]);

  function tutarYaz(r: number, baz: number, v: number | null) {
    setTaslak((d) => {
      const t = { ...(d.gider?.tutar ?? {}) };
      if (v === null || v === baz) delete t[String(r)];
      else t[String(r)] = v;
      return { ...d, gider: { ...(d.gider ?? {}), tutar: t } };
    });
  }

  function filtreyeCarpan() {
    const s = window.prompt(`Filtrelenen ${filtreli.length} satırın Bütçe TL tutarı hangi oranda değişsin? (ör. 10 = %10 artış, -5 = %5 azalış)`);
    if (s === null) return;
    const n = sayiOku(s);
    if (n === null) return;
    setTaslak((d) => {
      const t = { ...(d.gider?.tutar ?? {}) };
      for (const x of filtreli) {
        const v = Math.round(x.yeni * (1 + n / 100));
        if (v === x.baz) delete t[String(x.r)];
        else t[String(x.r)] = v;
      }
      return { ...d, gider: { ...(d.gider ?? {}), tutar: t } };
    });
  }

  async function importEt(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file");
    if (!(file instanceof File) || !file.size) return;
    if (Object.keys(tutarlar).length && !window.confirm("Satır bazlı tutar düzeltmelerin silinecek (yeni listeye satır numarasıyla eşlenemez). Devam?")) return;
    setMesgul(true);
    setHata(null);
    setMesaj("Yükleniyor…");
    try {
      const j = await dosyaYukle<{ id: string; satirSayisi: number; toplamTl: number; sayfa: string; eslesmeyenBaslik: string[] }>(
        "/api/butce/excel/gider",
        file,
        "excel-gider",
        blob,
        setMesaj,
      );
      setTaslak((d) => ({ ...d, gider: { importAnahtari: j.id } }));
      setMesaj(
        `"${j.sayfa}" sayfasından ${j.satirSayisi.toLocaleString("tr-TR")} satır alındı, toplam ${mn(j.toplamTl)} mn TL. Hesapla'ya basınca GT'ye yansır.` +
          (j.eslesmeyenBaslik.length ? ` Bulunamayan başlıklar (boş alındı): ${j.eslesmeyenBaslik.join(", ")}` : ""),
      );
    } catch (err) {
      setHata(err instanceof Error ? err.message : String(err));
      setMesaj(null);
    } finally {
      setMesgul(false);
    }
  }

  async function excelIndir() {
    if (!veri) return;
    const XLSX = await import("xlsx");
    const aoa: HucreDeger[][] = [["Gider bütçesi — yapıştırma alanı (web modülünden indirildi)"], veri.v.basliklar];
    for (const x of satirlar) {
      const s = [...x.s];
      s[P] = x.yeni;
      aoa.push(s);
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Gider_Bütçe");
    XLSX.writeFile(wb, `Gider_Butce_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  const sec = "rounded-md border border-slate-200 px-2 py-1 text-sm max-w-[220px]";
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl text-slate-600">
            Kaynak:{" "}
            <b>{importId ? "Dışarıdan yüklenen gider listesi" : "Bütçe Excel'indeki Gider_Bütçe sayfası"}</b>
            {veri ? ` — ${dolu.length.toLocaleString("tr-TR")} satır (kapasite ${veri.v.kapasite.toLocaleString("tr-TR")})` : ""}. Tutarı tek tek düzeltebilir,
            filtreye toplu oran uygulayabilir ya da Excel&apos;i indirip düzenleyip geri yükleyebilirsin (aynı başlıklar: HESAP_NO … Durum, başlık satırı
            üstte).
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={excelIndir} disabled={!veri} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs disabled:opacity-50">
              Excel indir (güncel tutarlarla)
            </button>
            {importId ? (
              <button
                type="button"
                onClick={() => setTaslak((d) => ({ ...d, gider: {} }))}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs"
              >
                Bütçe Excel&apos;indeki listeye dön
              </button>
            ) : null}
          </div>
        </div>
        <form onSubmit={importEt} className="mt-3 flex flex-wrap items-center gap-2">
          <input type="file" name="file" accept=".xlsx,.xls" required className="text-xs file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5" />
          <button type="submit" disabled={mesgul} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {mesgul ? "Yükleniyor…" : "Gider listesi import et"}
          </button>
        </form>
        {mesaj ? <p className="mt-2 text-xs text-emerald-700">{mesaj}</p> : null}
        {hata ? <p className="mt-2 whitespace-pre-wrap rounded bg-red-50 px-2 py-1 text-xs text-red-800">{hata}</p> : null}
      </div>

      {!veri ? (
        <p className="text-sm text-slate-500">{hata ? "" : "Gider listesi yükleniyor…"}</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-2">
              {(
                [
                  ["sirket", 2, "Şirket"],
                  ["grup", 3, "Hesap grubu"],
                  ["anaGrup", 6, "Gider ana grup"],
                  ["ay", 8, "Ay"],
                ] as const
              ).map(([k, i, ad]) => (
                <select
                  key={k}
                  value={f[k]}
                  onChange={(e) => {
                    setF({ ...f, [k]: e.target.value });
                    setSayfa(0);
                  }}
                  className={sec}
                >
                  <option value="">{ad}: tümü</option>
                  {secenek(i).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ))}
              <input
                value={f.ara}
                onChange={(e) => {
                  setF({ ...f, ara: e.target.value });
                  setSayfa(0);
                }}
                placeholder="Ara (hesap no, ad, açıklama)"
                className={`${sec} w-56`}
              />
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={sadeceDegisen} onChange={(e) => setSadeceDegisen(e.target.checked)} /> Sadece değişenler
              </label>
              <button type="button" onClick={filtreyeCarpan} className="ml-auto rounded-md border border-slate-300 px-2 py-1 text-xs">
                Filtreye % uygula
              </button>
            </div>
            <div className="max-h-[62vh] overflow-auto">
              <table className="min-w-full border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
                  <tr>
                    {["Satır", "Hesap no", "Şirket", "Hesap grubu", "Uzun ad", "Ana grup", "Alt grup", "Ay", "Adet", "Birim tutar", "Excel Bütçe TL", "Bütçe TL", "Açıklama"].map((h) => (
                      <th key={h} className="whitespace-nowrap border-b border-slate-200 px-2 py-1.5 text-left font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gorunen.map((x) => (
                    <tr key={x.r} className={x.yeni !== x.baz ? "bg-amber-50/40" : "hover:bg-slate-50"}>
                      <td className="border-b border-slate-100 px-2 py-1 text-slate-400">{x.r}</td>
                      <td className="border-b border-slate-100 px-2 py-1 font-mono">{metin(x.s[0])}</td>
                      <td className="border-b border-slate-100 px-2 py-1">{metin(x.s[2])}</td>
                      <td className="border-b border-slate-100 px-2 py-1">{metin(x.s[3])}</td>
                      <td className="max-w-[220px] truncate border-b border-slate-100 px-2 py-1" title={metin(x.s[5])}>
                        {metin(x.s[5])}
                      </td>
                      <td className="max-w-[180px] truncate border-b border-slate-100 px-2 py-1" title={metin(x.s[6])}>
                        {metin(x.s[6])}
                      </td>
                      <td className="max-w-[160px] truncate border-b border-slate-100 px-2 py-1" title={metin(x.s[7])}>
                        {metin(x.s[7])}
                      </td>
                      <td className="border-b border-slate-100 px-2 py-1">{metin(x.s[8])}</td>
                      <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums">{metin(x.s[12])}</td>
                      <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums">{typeof x.s[14] === "number" ? tl(x.s[14]) : metin(x.s[14])}</td>
                      <td className="border-b border-slate-100 px-2 py-1 text-right tabular-nums text-slate-500">{tl(x.baz)}</td>
                      <td className="border-b border-slate-100 px-1 py-0.5">
                        <TutarGirdi deger={x.yeni} baz={x.baz} onChange={(v) => tutarYaz(x.r, x.baz, v)} />
                      </td>
                      <td className="max-w-[220px] truncate border-b border-slate-100 px-2 py-1 text-slate-500" title={metin(x.s[16])}>
                        {metin(x.s[16])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs">
              <span>
                {filtreli.length.toLocaleString("tr-TR")} satır · Excel {mn(tBaz)} mn → <b>{mn(tYeni)} mn TL</b>{" "}
                <span className={farkSinifi(tYeni - tBaz)}>({mn(tYeni - tBaz)} mn)</span>
              </span>
              <span className="flex items-center gap-2">
                <button type="button" disabled={sayfa === 0} onClick={() => setSayfa(sayfa - 1)} className="rounded border px-2 py-0.5 disabled:opacity-40">
                  ‹
                </button>
                {sayfa + 1} / {Math.max(1, Math.ceil(filtreli.length / SAYFA_BOYU))}
                <button
                  type="button"
                  disabled={(sayfa + 1) * SAYFA_BOYU >= filtreli.length}
                  onClick={() => setSayfa(sayfa + 1)}
                  className="rounded border px-2 py-0.5 disabled:opacity-40"
                >
                  ›
                </button>
              </span>
            </div>
          </div>

          <div className="max-h-[75vh] overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-2 py-1.5 text-left">Şirket · grup (mn TL)</th>
                  <th className="px-2 py-1.5 text-right">Excel</th>
                  <th className="px-2 py-1.5 text-right">Güncel</th>
                </tr>
              </thead>
              <tbody>
                {grupOzet.map(([k, v]) => (
                  <tr key={k} className="border-t border-slate-100">
                    <td className="px-2 py-1">{k}</td>
                    <td className="px-2 py-1 text-right tabular-nums text-slate-500">{mn(v.baz)}</td>
                    <td className={`px-2 py-1 text-right tabular-nums ${Math.abs(v.yeni - v.baz) > 0.5 ? "font-semibold text-amber-800" : ""}`}>{mn(v.yeni)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
