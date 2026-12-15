"use client";

import { useEffect, useState } from "react";
import type { Degisiklikler, OzetMetrikler, Senaryo } from "@/lib/butce/excelModel/types";
import { OZET_ANAHTARLAR, OZET_ETIKET, farkSinifi, mn } from "./format";

type Props = {
  versiyon: string;
  baz: OzetMetrikler;
  taslak: Degisiklikler;
  taslakOzet: OzetMetrikler | null;
  aktifSenaryo: { id: string; ad: string } | null;
  senaryoYukle: (s: Senaryo) => void;
  senaryoKaydedildi: (s: Senaryo) => void;
};

export function degisiklikSayisi(d: Degisiklikler): number {
  return (
    Object.keys(d.prim ?? {}).length +
    Object.keys(d.parametreler ?? {}).length +
    Object.keys(d.makro ?? {}).length +
    Object.keys(d.gider?.tutar ?? {}).length +
    (d.gider?.importAnahtari ? 1 : 0)
  );
}

export default function SenaryoSekmesi({ versiyon, baz, taslak, taslakOzet, aktifSenaryo, senaryoYukle, senaryoKaydedildi }: Props) {
  const [liste, setListe] = useState<Senaryo[]>([]);
  const [secili, setSecili] = useState<Set<string>>(new Set());
  const [ad, setAd] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/butce/excel/senaryo")
      .then((r) => r.json())
      .then((j) => setListe(j.senaryolar ?? []))
      .catch((e) => setHata(String(e)));
  }, []);

  useEffect(() => {
    if (aktifSenaryo) setAd(aktifSenaryo.ad);
  }, [aktifSenaryo]);

  async function kaydet(guncelle: boolean) {
    if (!ad.trim()) return setHata("Senaryo adı gerekli.");
    setMesgul(true);
    setHata(null);
    try {
      const r = await fetch("/api/butce/excel/senaryo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: guncelle ? aktifSenaryo?.id : undefined, ad, aciklama, degisiklikler: taslak }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setListe(j.senaryolar);
      setSecili((s) => new Set([...s, j.senaryo.id]));
      senaryoKaydedildi(j.senaryo);
      setAciklama("");
    } catch (e) {
      setHata(e instanceof Error ? e.message : String(e));
    } finally {
      setMesgul(false);
    }
  }

  async function sil(s: Senaryo) {
    if (!window.confirm(`"${s.ad}" silinsin mi?`)) return;
    const r = await fetch(`/api/butce/excel/senaryo?id=${s.id}`, { method: "DELETE" });
    const j = await r.json();
    if (r.ok) setListe(j.senaryolar);
    else setHata(j.error);
  }

  const kolonlar: { ad: string; ozet: OzetMetrikler | null; not?: string }[] = [
    { ad: "Excel (baz)", ozet: baz },
    ...liste.filter((s) => secili.has(s.id)).map((s) => ({ ad: s.ad, ozet: s.ozet, not: s.modelVersiyon !== versiyon ? "eski model sürümüyle hesaplandı" : undefined })),
    ...(taslakOzet && degisiklikSayisi(taslak) ? [{ ad: "Güncel taslak", ozet: taslakOzet }] : []),
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Güncel taslağı senaryo olarak kaydet</h3>
        <p className="mt-1 text-xs text-slate-500">
          Taslakta {degisiklikSayisi(taslak)} değişiklik var. Kaydederken sunucu senaryoyu yeniden hesaplar ve özet metrikleri saklar.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Senaryo adı (ör. Prim +%35, TÜFE %30)" className="w-72 rounded-md border border-slate-200 px-2 py-1 text-sm" />
          <input value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Açıklama (opsiyonel)" className="w-80 rounded-md border border-slate-200 px-2 py-1 text-sm" />
          <button type="button" disabled={mesgul} onClick={() => kaydet(false)} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {mesgul ? "Hesaplanıyor…" : "Yeni senaryo kaydet"}
          </button>
          {aktifSenaryo ? (
            <button type="button" disabled={mesgul} onClick={() => kaydet(true)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs disabled:opacity-50">
              &quot;{aktifSenaryo.ad}&quot; üzerine kaydet
            </button>
          ) : null}
        </div>
        {hata ? <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-800">{hata}</p> : null}
      </section>

      <section className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="px-2 py-1.5 text-left">Karşılaştır</th>
              <th className="px-2 py-1.5 text-left">Senaryo</th>
              <th className="px-2 py-1.5 text-left">Değişiklik</th>
              <th className="px-2 py-1.5 text-left">Kaydeden / zaman</th>
              <th className="px-2 py-1.5 text-right">Kons. net kâr (mn)</th>
              <th className="px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {liste.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-2 py-3 text-center text-slate-500">
                  Henüz kayıtlı senaryo yok.
                </td>
              </tr>
            ) : null}
            {liste.map((s) => (
              <tr key={s.id} className={`border-t border-slate-100 ${aktifSenaryo?.id === s.id ? "bg-sky-50" : ""}`}>
                <td className="px-2 py-1">
                  <input
                    type="checkbox"
                    checked={secili.has(s.id)}
                    onChange={(e) =>
                      setSecili((x) => {
                        const y = new Set(x);
                        if (e.target.checked) y.add(s.id);
                        else y.delete(s.id);
                        return y;
                      })
                    }
                  />
                </td>
                <td className="px-2 py-1">
                  <div className="font-medium">{s.ad}</div>
                  {s.aciklama ? <div className="text-[11px] text-slate-500">{s.aciklama}</div> : null}
                </td>
                <td className="px-2 py-1">{degisiklikSayisi(s.degisiklikler)}</td>
                <td className="px-2 py-1 text-slate-500">
                  {s.olusturan ?? "—"} · {new Date(s.guncellemeIso).toLocaleString("tr-TR")}
                  {s.modelVersiyon !== versiyon ? <span className="ml-1 rounded bg-amber-100 px-1 text-amber-800">eski sürüm</span> : null}
                </td>
                <td className="px-2 py-1 text-right tabular-nums">{mn(s.ozet?.konsolideNetKar2027)}</td>
                <td className="whitespace-nowrap px-2 py-1 text-right">
                  <button type="button" onClick={() => senaryoYukle(s)} className="rounded border border-slate-300 px-2 py-0.5">
                    Taslağa yükle
                  </button>
                  <button type="button" onClick={() => sil(s)} className="ml-1 rounded border border-red-200 px-2 py-0.5 text-red-700">
                    Sil
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <h3 className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">Karşılaştırma (mn TL, 2027 yıl sonu)</h3>
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="px-2 py-1.5 text-left">Metrik</th>
              {kolonlar.map((k, i) => (
                <th key={i} className="px-2 py-1.5 text-right" title={k.not}>
                  {k.ad}
                  {k.not ? " *" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OZET_ANAHTARLAR.map((m) => (
              <tr key={m} className="border-t border-slate-100">
                <td className="px-2 py-1">{OZET_ETIKET[m]}</td>
                {kolonlar.map((k, i) => {
                  const v = k.ozet?.[m] ?? null;
                  const f = v !== null && i > 0 ? v - baz[m] : 0;
                  return (
                    <td key={i} className="px-2 py-1 text-right tabular-nums">
                      {mn(v)}
                      {i > 0 && v !== null && Math.abs(f) >= 0.5e5 ? <div className={`text-[10px] ${farkSinifi(f)}`}>{f > 0 ? "+" : ""}{mn(f)}</div> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
