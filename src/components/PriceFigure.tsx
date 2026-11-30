/** "$4.90" → "$4" with a smaller ".90". Whole-dollar prices render unchanged. */
export function PriceFigure({ value }: { value: string }) {
  const match = /^(\$[\d,]+)(\.\d+)$/.exec(value);
  if (!match) return <>{value}</>;
  return <>{match[1]}<span className="price-cents">{match[2]}</span></>;
}
