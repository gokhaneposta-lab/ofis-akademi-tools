/**
 * IronCalc'ın desteklemediği ya da Excel'den farklı hesapladığı formül kalıplarını
 * eşdeğer biçime çevirir. Her kural Excel'in kayıtlı değerleriyle hücre hücre doğrulandı
 * (bkz. hazirla.ts doğrulama adımı); yeni bir kalıp eklenirse doğrulama raporu farkı gösterir.
 */

function kapanis(s: string, ac: number): number {
  let d = 0;
  let tirnak = false;
  for (let i = ac; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') tirnak = !tirnak;
    if (tirnak) continue;
    if (ch === "(") d++;
    else if (ch === ")" && --d === 0) return i;
  }
  return -1;
}

function argumanlar(s: string): string[] {
  const out: string[] = [];
  let d = 0;
  let b = 0;
  let tirnak = false;
  let bas = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') tirnak = !tirnak;
    if (tirnak) continue;
    if (ch === "(") d++;
    else if (ch === ")") d--;
    else if (ch === "{") b++;
    else if (ch === "}") b--;
    else if (ch === "," && d === 0 && b === 0) {
      out.push(s.slice(bas, i));
      bas = i + 1;
    }
  }
  out.push(s.slice(bas));
  return out;
}

function fonksiyonDegistir(f: string, ad: string, yeni: (ic: string) => string | null): string {
  const re = new RegExp(`(?<![A-Z0-9_.])${ad}\\(`, "g");
  let sonuc = "";
  let son = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f))) {
    const ac = m.index + ad.length;
    const kap = kapanis(f, ac);
    if (kap < 0) break;
    const r = yeni(f.slice(ac + 1, kap));
    if (r === null) continue;
    sonuc += f.slice(son, m.index) + r;
    son = kap + 1;
    re.lastIndex = kap + 1;
  }
  return son === 0 ? f : sonuc + f.slice(son);
}

const SAYFA = String.raw`(?:'[^']+'!|[A-Za-z0-9_\u00C0-\u024F.]+!)?`;
const HUCRE = String.raw`${SAYFA}\$?[A-Z]{1,3}\$?\d+`;
const ARALIK = String.raw`${SAYFA}\$?[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d+`;
const ARG = String.raw`[^,()]+(?:\([^()]*\))?`;

function offsetKur(baslangic: string, satir: string, sutun: string): string | null {
  const s = satir.trim();
  const c = sutun.trim();
  if (s === "1") return `OFFSET(${baslangic},0,0,1,${c})`;
  if (c === "1") return `OFFSET(${baslangic},0,0,${s},1)`;
  return null;
}

/** `X:INDEX(r,1,n)` ve `INDEX(r,1,1):INDEX(r,1,n)` → `OFFSET(X,0,0,1,n)` */
function indexAralik(f: string): string {
  const ikili = new RegExp(String.raw`INDEX\((${ARALIK}),\s*1\s*,\s*1\s*\):INDEX\(\1,\s*(${ARG})\s*,\s*(${ARG})\)`, "g");
  f = f.replace(ikili, (tam, aralik: string, s: string, c: string) => offsetKur(aralik.split(":")[0], s, c) ?? tam);
  const tekli = new RegExp(String.raw`(${HUCRE}):INDEX\((${ARALIK}),\s*(${ARG})\s*,\s*(${ARG})\)`, "g");
  return f.replace(tekli, (tam, bas: string, aralik: string, s: string, c: string) => {
    const sayfa = (aralik.match(/^(.*!)/) ?? [""])[0];
    return offsetKur(bas.includes("!") ? bas : sayfa + bas, s, c) ?? tam;
  });
}

const tekAramaCagrisi = (t: string) => /^(SEARCH|FIND)\(/.test(t) && kapanis(t, t.indexOf("(")) === t.length - 1;
const salAralik = new RegExp(`^${ARALIK}$`);
const salHucre = new RegExp(`^${HUCRE}$`);

/** Dizi bağlamında ISNUMBER skaler döner; IFERROR eleman bazında çalışır. */
function isnumberDizi(f: string): string {
  return fonksiyonDegistir(f, "ISNUMBER", (ic) => {
    const t = ic.trim();
    if (tekAramaCagrisi(t)) return `(IFERROR(${t},0)>0)`;
    if (salAralik.test(t)) return `(IFERROR((${t}<>"")*(${t}=${t}*1),0)>0)`;
    return null;
  });
}

function iserrorArama(f: string): string {
  return fonksiyonDegistir(f, "ISERROR", (ic) => {
    const t = ic.trim();
    return tekAramaCagrisi(t) ? `(IFERROR(${t},0)=0)` : null;
  });
}

/** Excel'de boş aranan değer #N/A verir; IronCalc boş satırı eşleştirir. */
function vlookupBos(f: string): string {
  return fonksiyonDegistir(f, "VLOOKUP", (ic) => {
    const ilk = argumanlar(ic)[0].trim();
    return salHucre.test(ilk) ? `IF(ISBLANK(${ilk}),NA(),VLOOKUP__(${ic}))` : null;
  }).replace(/VLOOKUP__\(/g, "VLOOKUP(");
}

/** `SUM(SUMIFS(..., {"a","b"}))` → `(SUMIFS(..,"a")+SUMIFS(..,"b"))` */
function sumSumifsDizi(f: string): string {
  return fonksiyonDegistir(f, "SUM", (ic) => {
    const t = ic.trim();
    if (!t.startsWith("SUMIFS(") || kapanis(t, 6) !== t.length - 1) return null;
    const args = argumanlar(t.slice(7, -1));
    const di = args.findIndex((a) => /^\s*\{.*\}\s*$/.test(a));
    if (di < 0) return null;
    const ogeler = argumanlar(args[di].trim().slice(1, -1).replace(/;/g, ","));
    return "(" + ogeler.map((o) => `SUMIFS(${args.map((a, i) => (i === di ? o : a)).join(",")})`).join("+") + ")";
  });
}

export function donustur(formul: string): string {
  let f = formul;
  if (f.includes(":INDEX(")) f = indexAralik(f);
  if (f.includes("ISNUMBER(")) f = isnumberDizi(f);
  if (f.includes("ISERROR(")) f = iserrorArama(f);
  if (f.includes("VLOOKUP(")) f = vlookupBos(f);
  if (f.includes("{") && f.includes("SUMIFS(")) f = sumSumifsDizi(f);
  return f;
}
