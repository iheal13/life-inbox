// Category colors. The first 8 are a validated categorical set (CVD-safe adjacent
// pairs, >=3:1 against the app's dark surface #0c0c14). The extras are offered in
// the color picker only; every place a category color appears also shows its name.
export const CATEGORY_COLORS = [
  "#338ced", // azul
  "#e76624", // naranja
  "#00a888", // aqua
  "#d28e05", // ámbar
  "#e24d8b", // magenta
  "#0aac23", // verde
  "#9887ef", // violeta
  "#eb6263", // rojo
];

export const EXTRA_COLORS = ["#22c3e6", "#a3c72a", "#f08ad0", "#c9a27a"];

export const ALL_COLORS = [...CATEGORY_COLORS, ...EXTRA_COLORS];

/** Random color, preferring ones no category uses yet. Call only from handlers/effects. */
export function pickColor(used: string[]): string {
  const free = CATEGORY_COLORS.filter((c) => !used.includes(c));
  const freeExtra = EXTRA_COLORS.filter((c) => !used.includes(c));
  const pool = free.length ? free : freeExtra.length ? freeExtra : ALL_COLORS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function hexToRgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
