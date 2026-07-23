// Число для CSS: до 2 знаков после запятой, без хвостовых нулей.
export function n2(x: number): string {
  const r = Math.round(x * 100) / 100;
  // -0 → 0
  return String(r === 0 ? 0 : r);
}

// Значение border-radius. Если радиус >= половины меньшей стороны — это «пилюля»
// (Figma полностью скругляет), отдаём 999px: останется пилюлей при любом размере
// элемента. Иначе точный px (на большом боксе точный маленький радиус смотрелся бы
// «квадратным»).
export function radiusValue(radius: number, w: number, h: number): string {
  const minSide = Math.min(w, h);
  if (w > 0 && h > 0 && radius >= minSide / 2 - 0.01) {
    return "999px";
  }
  return radius + "px";
}
