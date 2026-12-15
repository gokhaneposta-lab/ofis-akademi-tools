export type HucreDeger = number | string | boolean | null;

export type PrimSatir = {
  /** Şirket|Kanal1|Kanal2|Tarife — model yeniden yüklense de senaryoyu eşlemek için */
  anahtar: string;
  satir: number;
  sirket: string;
  kanal1: string;
  kanal2: string;
  tarifeGrubu: string;
  ys2026: number;
  hedef2026: number | null;
  oncekiSurum: number | null;
  hesaplanan: number;
  kullanilan: number;
  artis: number | null;
  elle: number | null;
};

export type ParametreSatir = {
  satir: number;
  bolum: string;
  etiket: string;
  deger: HucreDeger;
  formul: boolean;
  aciklama: string;
};

export type MakroTablo = {
  basliklar: { sutun: number; ad: string }[];
  satirlar: { satir: number; ad: string; degerler: Record<number, number | null> }[];
};

export type GiderVeri = {
  basliklar: string[];
  /** A..S değerleri; satirlar[i] Excel'de 3 + i. satırdır */
  satirlar: HucreDeger[][];
  kapasite: number;
};

export type Tablo = {
  baslik: string;
  kolonlar: string[];
  satirlar: { kod: string; ad: string; degerler: (number | null)[]; toplam?: boolean }[];
};

export type NakitSirket = "BS" | "BE" | "KONSOLİDE";

export type HesapSonucu = {
  sureMs: number;
  gt: { BS: Tablo; BE: Tablo };
  bilanco: { BS: Tablo; BE: Tablo; konsolide: Tablo };
  nakit: Record<NakitSirket, Tablo>;
  konsolideGt: Tablo & { secim: { ay: number; gosterim: string; yil: number } };
  prim: Record<number, { hesaplanan: number; kullanilan: number }>;
  parametreler: Record<number, HucreDeger>;
  ozet: OzetMetrikler;
};

export type OzetMetrikler = {
  bsPrim2027: number;
  bePrim2027: number;
  bsNetKar2027: number;
  beNetKar2027: number;
  konsolideNetKar2027: number;
  bsOzsermaye2027: number;
  beOzsermaye2027: number;
  bsNakit2027: number;
  beNakit2027: number;
  bsTeknikKar2027: number;
  beTeknikKar2027: number;
};

export type Dogrulama = {
  formulSayisi: number;
  esit: number;
  sayisalFark: number;
  metinFark: number;
  donusturulen: number;
  ornekler: { hucre: string; excel: string; motor: string; formul: string }[];
};

export type ModelMeta = {
  versiyon: string;
  dosyaAdi: string;
  yukleyen: string | null;
  yuklemeIso: string;
  dogrulama: Dogrulama;
  dondurma: { gerekli: number; aktif: number; dondurulan: number; tamHesapMs: number; hizliHesapMs: number };
  girdiler: {
    prim: PrimSatir[];
    parametreler: ParametreSatir[];
    makro: MakroTablo;
    gider: { basliklar: string[]; satirSayisi: number; kapasite: number; toplamTl: number };
  };
  baz: HesapSonucu;
};

/** Kullanıcının web'den girdiği değişiklikler. Anahtarlar model yeniden yüklense de geçerli kalır. */
export type Degisiklikler = {
  prim?: Record<string, { artis?: number | null; elle?: number | null }>;
  /** Parametreler satır no → değer (etiket kontrolüyle uygulanır) */
  parametreler?: Record<string, { etiket: string; deger: number | null }>;
  /** "satir|sutun" → değer */
  makro?: Record<string, number | null>;
  /** Gider: kaydedilmiş import anahtarı ve/veya Excel satır no → Bütçe TL düzeltmesi */
  gider?: { importAnahtari?: string | null; tutar?: Record<string, number> };
  konsolideGt?: { ay?: number; gosterim?: "Kümülatif" | "Aylık"; yil?: number };
};

export type Senaryo = {
  id: string;
  ad: string;
  aciklama: string;
  olusturan: string | null;
  olusturmaIso: string;
  guncellemeIso: string;
  modelVersiyon: string;
  degisiklikler: Degisiklikler;
  ozet: OzetMetrikler | null;
};
