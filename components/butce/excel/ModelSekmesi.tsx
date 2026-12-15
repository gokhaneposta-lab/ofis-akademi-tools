"use client";

import { useState } from "react";
import type { Dogrulama, ModelMeta } from "@/lib/butce/excelModel/types";
import { dosyaYukle } from "./yukle";

type Props = { meta: ModelMeta | null; blob: boolean; blobUyari: string | null; yuklendi: () => void };

function DogrulamaKutusu({ d }: { d: Dogrulama }) {
  return (
    <div className="text-xs">
      <p>
        {d.formulSayisi.toLocaleString("tr-TR")} formül Excel&apos;in kendi sonucuyla karşılaştırıldı:{" "}
        <b className={d.sayisalFark ? "text-red-700" : "text-emerald-700"}>sayısal fark {d.sayisalFark}</b>, metin farkı {d.metinFark} (
        {d.donusturulen.toLocaleString("tr-TR")} formül motor uyumu için dönüştürüldü).
      </p>
      {d.ornekler.length ? (
        <table className="mt-2 min-w-full text-[11px]">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="pr-2">Hücre</th>
              <th className="pr-2">Excel</th>
              <th className="pr-2">Motor</th>
              <th>Formül</th>
            </tr>
          </thead>
          <tbody>
            {d.ornekler.map((o) => (
              <tr key={o.hucre} className="border-t border-slate-100 align-top">
                <td className="pr-2 font-mono">{o.hucre}</td>
                <td className="pr-2">{o.excel}</td>
                <td className="pr-2">{o.motor}</td>
                <td className="break-all font-mono text-slate-500">{o.formul}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

export default function ModelSekmesi({ meta, blob, blobUyari, yuklendi }: Props) {
  const [mesgul, setMesgul] = useState(false);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [hataDogrulama, setHataDogrulama] = useState<Dogrulama | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [dosya, setDosya] = useState<File | null>(null);

  async function yukle(zorla: boolean) {
    if (!dosya) return;
    setMesgul(true);
    setHata(null);
    setHataDogrulama(null);
    setLog([]);
    const t = Date.now();
    const sayac = setInterval(() => setMesaj(`Excel motorda hesaplanıyor ve Excel ile hücre hücre doğrulanıyor… ${Math.round((Date.now() - t) / 1000)} sn (≈1 dk)`), 1000);
    try {
      const j = await dosyaYukle<{ versiyon: string; log: string[] }>(
        `/api/butce/excel/hazirla${zorla ? "?zorla=1" : ""}`,
        dosya,
        "excel-model",
        blob,
        setMesaj,
      );
      setLog(j.log);
      setMesaj(`Model yayında: ${j.versiyon}`);
      yuklendi();
    } catch (e) {
      const detay = (e as Error & { detay?: { dogrulama?: Dogrulama } }).detay;
      setHata(e instanceof Error ? e.message : String(e));
      setHataDogrulama(detay?.dogrulama ?? null);
      setMesaj(null);
    } finally {
      clearInterval(sayac);
      setMesgul(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Bütçe Excel&apos;i</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Bereket Grup bütçe modülü Excel&apos;i (v3.20 şablonu) yüklenir; tüm formüller sunucuda bir hesap motorunda çalıştırılır ve önce Excel&apos;in kendi
          sonuçlarıyla birebir karşılaştırılır. Tek bir sayısal fark varsa model yayına alınmaz. Excel&apos;de formül/yapı değişikliği yaptığında yeni sürümü buradan
          yükle; kayıtlı senaryolar (prim, varsayım, gider değişiklikleri) yeni sürüme otomatik uygulanır.
        </p>
        {blobUyari ? <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">{blobUyari}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => setDosya(e.target.files?.[0] ?? null)}
            className="text-sm file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5"
          />
          <button type="button" disabled={!dosya || mesgul} onClick={() => yukle(false)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {mesgul ? "İşleniyor…" : "Yükle ve doğrula"}
          </button>
        </div>
        {mesaj ? <p className="mt-2 text-sm text-emerald-700">{mesaj}</p> : null}
        {hata ? (
          <div className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            <p className="whitespace-pre-wrap">{hata}</p>
            {hataDogrulama ? (
              <>
                <div className="mt-2 text-slate-800">
                  <DogrulamaKutusu d={hataDogrulama} />
                </div>
                <button type="button" onClick={() => yukle(true)} className="mt-2 rounded border border-red-300 px-3 py-1 text-xs">
                  Farklara rağmen yayına al
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {log.length ? <pre className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-2 text-[11px] text-slate-600">{log.join("\n")}</pre> : null}
      </section>

      {meta ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <h3 className="font-semibold text-slate-900">Yayındaki model</h3>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-[180px_1fr]">
            <dt className="text-slate-500">Dosya</dt>
            <dd>{meta.dosyaAdi}</dd>
            <dt className="text-slate-500">Sürüm</dt>
            <dd className="font-mono text-xs">{meta.versiyon}</dd>
            <dt className="text-slate-500">Yükleyen / zaman</dt>
            <dd>
              {meta.yukleyen ?? "—"} · {new Date(meta.yuklemeIso).toLocaleString("tr-TR")}
            </dd>
            <dt className="text-slate-500">Girdiler</dt>
            <dd>
              {meta.girdiler.prim.length} prim satırı, {meta.girdiler.parametreler.length} parametre, {meta.girdiler.makro.satirlar.length} ay makro,{" "}
              {meta.girdiler.gider.satirSayisi.toLocaleString("tr-TR")} gider satırı
            </dd>
            <dt className="text-slate-500">Hız</dt>
            <dd>
              Tam Excel hesabı {(meta.dondurma.tamHesapMs / 1000).toFixed(1)} sn → web hesabı {(meta.dondurma.hizliHesapMs / 1000).toFixed(1)} sn (girdilerden
              etkilenmeyen {meta.dondurma.dondurulan.toLocaleString("tr-TR")} formül sabitlendi, {meta.dondurma.aktif.toLocaleString("tr-TR")} formül canlı)
            </dd>
          </dl>
          <div className="mt-3 rounded-lg bg-slate-50 p-3">
            <DogrulamaKutusu d={meta.dogrulama} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
