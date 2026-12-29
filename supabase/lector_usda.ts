// Lee el archivo oficial de USDA (SR Legacy, CSV) y deja solo calorías y macros. Se usó una vez, el 29/12/2026, para llenar la tabla public.usda.
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
export async function leer(z: Uint8Array) {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength); let e = z.length - 22; while (e > 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), arch: Record<string, [number, number, number]> = {};
  for (let i = 0; i < n; i++) { const cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true), met = v.getUint16(p + 10, true);
    arch[new TextDecoder().decode(z.subarray(p + 46, p + 46 + nl)).split("/").pop()!] = [off, cs, met]; p += 46 + nl + xl + cl; }
  const texto = (nombre: string) => { const [off, cs, met] = arch[nombre]; const ini = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true); let s: ReadableStream<any> = new Blob([z.subarray(ini, ini + cs) as any]).stream(); if (met === 8) s = s.pipeThrough(new DecompressionStream("deflate-raw")); return s.pipeThrough(new TextDecoderStream()); };
  const f = new Map<number, any[]>(); let r = "";
  for await (const t of texto("food.csv")) r += t;
  for (const m of r.matchAll(/^"?(\d+)"?,"?sr_legacy_food"?,(?:"((?:[^"]|"")*)"|([^,\n]*)),/gm)) f.set(+m[1], [+m[1], (m[2] ?? m[3]).replace(/""/g, '"'), null, null, null, null]);
  const col: Record<string, number> = { "1008": 2, "1003": 3, "1005": 4, "1004": 5 }; let resto = "", filas = 0;
  const re = /^"?\d+"?,"?(\d+)"?,"?(100[3458])"?,"?([\d.]+)"?/gm;
  for await (const t of texto("food_nutrient.csv")) { const s = resto + t, c = s.lastIndexOf("\n") + 1; resto = s.slice(c); for (const m of s.slice(0, c).matchAll(re)) { const a = f.get(+m[1]); if (a) { a[col[m[2]]] = +m[3]; filas++; } } }
  return { archivos: Object.keys(arch), filas, foods: [...f.values()] };
}
