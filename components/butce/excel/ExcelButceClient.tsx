"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Degisiklikler, HesapSonucu, ModelMeta, Senaryo, Tablo } from "@/lib/butce/excelModel/types";
import { type Birim, farkSinifi, mn } from "./format";
import GiderSekmesi from "./GiderSekmesi";
import ModelSekmesi from "./ModelSekmesi";
import PrimSekmesi from "./PrimSekmesi";
import SenaryoSekmesi, { degisiklikSayisi } from "./SenaryoSekmesi";
import TabloGorunum from "./TabloGorunum";
import VarsayimSekmesi from "./VarsayimSekmesi";

const TASLAK_ANAHTAR = "butce-excel-taslak-v1";

const SEKMELER = [
  ["prim", "Prim hedefi"],
  ["varsayim", "Genel varsayımlar"],
  ["gider", "Gider bütçesi"],
  ["gt", "Gelir tablosu"],
  ["bilanco", "Bilanço & nakit"],
  ["senaryo", "Senaryolar"],
  ["model", "Model / Excel"],
] as const;
type Sekme = (typeof SEKMELER)[number][0];

type Durum = { meta: ModelMeta | null; blob: boolean; blobUyari: string | null };

function temizle(d: Degisiklikler): Degisiklikler {
  const o: Degisiklikler = {};
  if (d.prim && Object.keys(d.prim).length) o.prim = d.prim;
  if (d.parametreler && Object.keys(d.parametreler).length) o.parametreler = d.parametreler;
  if (d.makro && Object.keys(d.makro).length) o.makro = d.makro;
  const g: NonNullable<Degisiklikler["gider"]> = {};
  if (d.gider?.importAnahtari) g.importAnahtari = d.gider.importAnahtari;
  if (d.gider?.tutar && Object.keys(d.gider.tutar).length) g.tutar = d.gider.tutar;
  if (Object.keys(g).length) o.gider = g;
  if (d.konsolideGt && Object.keys(d.konsolideGt).length) o.konsolideGt = d.konsolideGt;
  return o;
}

export default function ExcelButceClient() {
  const [durum, setDurum] = useState<Durum | null>(null);
  const [yukHata, setYukHata] = useState<string | null>(null);
  const [sekme, setSekme] = useState<Sekme>("prim");
  const [taslak, setTaslakHam] = useState<Degisiklikler>({});
  const [sonuc, setSonuc] = useState<{ s: HesapSonucu; anahtar: string } | null>(null);
  const [hesaplaniyor, setHesaplaniyor] = useState(false);
  const [hesapHata, setHesapHata] = useState<string | null>(null);
  const [uyarilar, setUyarilar] = useState<string[]>([]);
  const [aktifSenaryo, setAktifSenaryo] = useState<{ id: string; ad: string } | null>(null);
  const [birim, setBirim] = useState<Birim>("mn");
  const [gtSecim, setGtSecim] = useState<"BS" | "BE" | "KONS">("BS");
  const [bilSecim, setBilSecim] = useState<"BS" | "BE" | "KONS" | "nBS" | "nBE" | "nKONS">("BS");

  const durumYukle = useCallback(async () => {
    try {
      const r = await fetch("/api/butce/excel", { cache: "no-store" });
      const j = (await r.json()) as Durum & { error?: string };
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setDurum(j);
      if (j.meta) setSonuc({ s: j.meta.baz, anahtar: "{}" });
      else setSekme("model");
    } catch (e) {
      setYukHata(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    durumYukle();
    try {
      const k = localStorage.getItem(TASLAK_ANAHTAR);
      if (k) {
        const x = JSON.parse(k) as { taslak: Degisiklikler; aktifSenaryo?: { id: string; ad: string } | null };
        setTaslakHam(x.taslak ?? {});
        setAktifSenaryo(x.aktifSenaryo ?? null);
      }
    } catch {
      /* bozuk taslak yok sayılır */
    }
  }, [durumYukle]);

  const setTaslak = useCallback((f: (d: Degisiklikler) => Degisiklikler) => setTaslakHam((d) => temizle(f(d))), []);

  useEffect(() => {
    localStorage.setItem(TASLAK_ANAHTAR, JSON.stringify({ taslak, aktifSenaryo }));
  }, [taslak, aktifSenaryo]);

  const taslakAnahtar = useMemo(() => JSON.stringify(temizle(taslak)), [taslak]);
  const kirli = sonuc !== null && sonuc.anahtar !== taslakAnahtar;
  const meta = durum?.meta ?? null;

  async function hesapla() {
    setHesaplaniyor(true);
    setHesapHata(null);
    try {
      const r = await fetch("/api/butce/excel/hesapla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ degisiklikler: taslak }),
      });
      const raw = await r.text();
      const j = raw ? JSON.parse(raw) : {};
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      if (meta && j.versiyon !== meta.versiyon) await durumYukle();
      setSonuc({ s: j.sonuc, anahtar: taslakAnahtar });
      setUyarilar(j.uyarilar ?? []);
    } catch (e) {
      setHesapHata(e instanceof Error ? e.message : String(e));
    } finally {
      setHesaplaniyor(false);
    }
  }

  function taslagiSifirla() {
    if (degisiklikSayisi(taslak) && !window.confirm("Taslaktaki tüm değişiklikler silinsin mi?")) return;
    setTaslakHam({});
    setAktifSenaryo(null);
    if (meta) setSonuc({ s: meta.baz, anahtar: "{}" });
  }

  function senaryoYukle(s: Senaryo) {
    setTaslakHam(temizle(s.degisiklikler));
    setAktifSenaryo({ id: s.id, ad: s.ad });
    setSonuc(null);
    setSekme("prim");
  }

  if (yukHata) return <p className="rounded bg-red-50 p-3 text-sm text-red-800">{yukHata}</p>;
  if (!durum) return <p className="text-sm text-slate-500">Yükleniyor…</p>;

  const s = sonuc?.s ?? null;
  const baz = meta?.baz ?? null;
  const ayniKonsSecim = s && baz && JSON.stringify(s.konsolideGt.secim) === JSON.stringify(baz.konsolideGt.secim);

  const tabloSec = (): { t: Tablo; b: Tablo | null } | null => {
    if (!s || !baz) return null;
    if (sekme === "gt") {
      if (gtSecim === "KONS") return { t: s.konsolideGt, b: ayniKonsSecim ? baz.konsolideGt : null };
      return { t: s.gt[gtSecim], b: baz.gt[gtSecim] };
    }
    const m: Record<typeof bilSecim, [Tablo, Tablo]> = {
      BS: [s.bilanco.BS, baz.bilanco.BS],
      BE: [s.bilanco.BE, baz.bilanco.BE],
      KONS: [s.bilanco.konsolide, baz.bilanco.konsolide],
      nBS: [s.nakit.BS, baz.nakit.BS],
      nBE: [s.nakit.BE, baz.nakit.BE],
      nKONS: [s.nakit["KONSOLİDE"], baz.nakit["KONSOLİDE"]],
    };
    return { t: m[bilSecim][0], b: m[bilSecim][1] };
  };

  const kartlar: [string, number, number][] =
    s && baz
      ? [
          ["BS prim", s.ozet.bsPrim2027, baz.ozet.bsPrim2027],
          ["BE prim", s.ozet.bePrim2027, baz.ozet.bePrim2027],
          ["BS net kâr", s.ozet.bsNetKar2027, baz.ozet.bsNetKar2027],
          ["BE net kâr", s.ozet.beNetKar2027, baz.ozet.beNetKar2027],
          ["Konsolide net kâr", s.ozet.konsolideNetKar2027, baz.ozet.konsolideNetKar2027],
          ["BS özsermaye", s.ozet.bsOzsermaye2027, baz.ozet.bsOzsermaye2027],
          ["BE özsermaye", s.ozet.beOzsermaye2027, baz.ozet.beOzsermaye2027],
        ]
      : [];

  const dugme = (aktif: boolean) => `rounded-md px-3 py-1.5 text-sm font-medium ${aktif ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;
  const kucukDugme = (aktif: boolean) => `px-3 py-1 text-xs ${aktif ? "bg-slate-900 text-white" : "bg-white text-slate-600"}`;

  return (
    <div className="relative left-1/2 w-[calc(100vw-2rem)] max-w-[1700px] -translate-x-1/2 space-y-4">
      {meta ? (
        <div className="sticky top-0 z-40 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={hesapla}
              disabled={hesaplaniyor}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${kirli || !sonuc ? "bg-amber-600 hover:bg-amber-700" : "bg-slate-900"}`}
            >
              {hesaplaniyor ? "Hesaplanıyor… (~3 sn)" : kirli || !sonuc ? "Hesapla" : "Hesaplandı ✓"}
            </button>
            <span className="text-xs text-slate-500">
              {degisiklikSayisi(taslak)} değişiklik
              {aktifSenaryo ? (
                <>
                  {" "}
                  · senaryo: <b>{aktifSenaryo.ad}</b>
                </>
              ) : null}
              {kirli ? " · sonuçlar güncel değil" : s ? ` · ${(s.sureMs / 1000).toFixed(1)} sn` : ""}
            </span>
            <button type="button" onClick={taslagiSifirla} className="rounded-md border border-slate-300 px-2 py-1 text-xs">
              Excel&apos;e döndür
            </button>
            <div className="ml-auto flex flex-wrap gap-3">
              {kartlar.map(([ad, v, b]) => (
                <div key={ad} className="text-right">
                  <div className="text-[10px] uppercase tracking-wide text-slate-500">{ad}</div>
                  <div className="text-sm font-semibold tabular-nums">{mn(v)}</div>
                  <div className={`text-[10px] tabular-nums ${farkSinifi(v - b)}`}>{Math.abs(v - b) >= 0.5e5 ? `${v > b ? "+" : ""}${mn(v - b)}` : "baz"}</div>
                </div>
              ))}
            </div>
          </div>
          {hesapHata ? <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-800">{hesapHata}</p> : null}
          {uyarilar.length ? <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">{uyarilar.join(" · ")}</p> : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1">
        {SEKMELER.map(([k, ad]) => (
          <button key={k} type="button" onClick={() => setSekme(k)} disabled={!meta && k !== "model"} className={`${dugme(sekme === k)} disabled:opacity-40`}>
            {ad}
          </button>
        ))}
        <span className="ml-auto self-center text-xs text-slate-500">Üst özet kartları milyon TL</span>
      </div>

      {sekme === "model" ? <ModelSekmesi meta={meta} blob={durum.blob} blobUyari={durum.blobUyari} yuklendi={durumYukle} /> : null}

      {meta && sekme === "prim" ? <PrimSekmesi prim={meta.girdiler.prim} taslak={taslak} setTaslak={setTaslak} sonuc={kirli ? null : s} /> : null}
      {meta && sekme === "varsayim" ? (
        <VarsayimSekmesi parametreler={meta.girdiler.parametreler} makro={meta.girdiler.makro} taslak={taslak} setTaslak={setTaslak} sonuc={s} />
      ) : null}
      {meta && sekme === "gider" ? <GiderSekmesi versiyon={meta.versiyon} taslak={taslak} setTaslak={setTaslak} blob={durum.blob} /> : null}

      {meta && (sekme === "gt" || sekme === "bilanco") ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex overflow-hidden rounded-md border border-slate-200">
              {sekme === "gt"
                ? (
                    [
                      ["BS", "Bereket Sigorta"],
                      ["BE", "Bereket Emeklilik"],
                      ["KONS", "Konsolide GT (branş)"],
                    ] as const
                  ).map(([k, ad]) => (
                    <button key={k} type="button" onClick={() => setGtSecim(k)} className={kucukDugme(gtSecim === k)}>
                      {ad}
                    </button>
                  ))
                : (
                    [
                      ["BS", "Bilanço BS"],
                      ["BE", "Bilanço BE"],
                      ["KONS", "Bilanço konsolide"],
                      ["nBS", "Nakit BS"],
                      ["nBE", "Nakit BE"],
                      ["nKONS", "Nakit konsolide"],
                    ] as const
                  ).map(([k, ad]) => (
                    <button key={k} type="button" onClick={() => setBilSecim(k)} className={kucukDugme(bilSecim === k)}>
                      {ad}
                    </button>
                  ))}
            </div>
            {sekme === "gt" && gtSecim === "KONS" && s ? (
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={taslak.konsolideGt?.ay ?? s.konsolideGt.secim.ay}
                  onChange={(e) => setTaslak((d) => ({ ...d, konsolideGt: { ...d.konsolideGt, ay: Number(e.target.value) } }))}
                  className="rounded border border-slate-200 px-1 py-0.5"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Ay {i + 1}
                    </option>
                  ))}
                </select>
                <select
                  value={taslak.konsolideGt?.gosterim ?? s.konsolideGt.secim.gosterim}
                  onChange={(e) => setTaslak((d) => ({ ...d, konsolideGt: { ...d.konsolideGt, gosterim: e.target.value as "Kümülatif" | "Aylık" } }))}
                  className="rounded border border-slate-200 px-1 py-0.5"
                >
                  <option>Kümülatif</option>
                  <option>Aylık</option>
                </select>
                <select
                  value={taslak.konsolideGt?.yil ?? s.konsolideGt.secim.yil}
                  onChange={(e) => setTaslak((d) => ({ ...d, konsolideGt: { ...d.konsolideGt, yil: Number(e.target.value) } }))}
                  className="rounded border border-slate-200 px-1 py-0.5"
                >
                  <option value={2027}>2027</option>
                  <option value={2026}>2026</option>
                </select>
                <span className="text-slate-500">
                  Gösterilen: {s.konsolideGt.secim.yil} · ay {s.konsolideGt.secim.ay} · {s.konsolideGt.secim.gosterim}
                  {kirli ? " (seçimi uygulamak için Hesapla)" : ""}
                </span>
              </div>
            ) : null}
            <div className="ml-auto flex overflow-hidden rounded-md border border-slate-200">
              {(["TL", "bin", "mn"] as const).map((b) => (
                <button key={b} type="button" onClick={() => setBirim(b)} className={kucukDugme(birim === b)}>
                  {b === "TL" ? "TL" : b === "bin" ? "Bin TL" : "Mn TL"}
                </button>
              ))}
            </div>
          </div>
          {(() => {
            const x = tabloSec();
            if (!x) return <p className="text-sm text-slate-500">Senaryo yüklendi; sonuçlar için Hesapla.</p>;
            return <TabloGorunum tablo={x.t} baz={sonuc?.anahtar === "{}" ? null : x.b} birim={birim} />;
          })()}
        </div>
      ) : null}

      {meta && sekme === "senaryo" ? (
        <SenaryoSekmesi
          versiyon={meta.versiyon}
          baz={meta.baz.ozet}
          taslak={taslak}
          taslakOzet={kirli ? null : (s?.ozet ?? null)}
          aktifSenaryo={aktifSenaryo}
          senaryoYukle={senaryoYukle}
          senaryoKaydedildi={(x) => setAktifSenaryo({ id: x.id, ad: x.ad })}
        />
      ) : null}
    </div>
  );
}
