// Число для CSS: до 2 знаков после запятой, без хвостовых нулей.
export function n2(x: number): string {
  const r = Math.round(x * 100) / 100;
  // -0 → 0
  return String(r === 0 ? 0 : r);
}
