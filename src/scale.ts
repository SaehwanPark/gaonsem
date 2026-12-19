// Normalize before multiplying by a pixel count. Opposite finite extremes can overflow on subtraction.
export function fraction(value: number, low: number, high: number) {
  if (low === high) return 0.5;
  if (Number.isFinite(high - low)) return (value - low) / (high - low);
  return (value / 2 - low / 2) / (high / 2 - low / 2);
}

export function significant(value: number, digits: number) {
  const rounded = value.toPrecision(digits);
  const number = Number(rounded);
  return Number.isFinite(number) ? String(number) : rounded;
}
