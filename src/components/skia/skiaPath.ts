import { Skia, type SkPath } from "@shopify/react-native-skia";

export function buildSvgArcPath(
  cx: number,
  cy: number,
  radius: number,
  progress: number
): SkPath {
  const clamped = Math.max(0.02, Math.min(0.999, progress));
  const startRad = -Math.PI / 2;
  const endRad = startRad + clamped * Math.PI * 2;
  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy + radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy + radius * Math.sin(endRad);
  const largeArc = clamped > 0.5 ? 1 : 0;
  const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  return Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
}

export function buildSvgPolylinePath(
  points: Array<{ x: number; y: number }>,
  close = false
): SkPath {
  if (points.length === 0) return Skia.Path.Make();
  const cmds = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
  if (close) cmds.push("Z");
  return Skia.Path.MakeFromSVGString(cmds.join(" ")) ?? Skia.Path.Make();
}

export function buildSvgCubicRibbonPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ribbonThickness: number
): SkPath {
  const midX = (x1 + x2) / 2;
  const t = Math.max(4, ribbonThickness);
  const y1b = y1 + t;
  const y2b = y2 + t;
  const d = [
    `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    `C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    `L ${x2.toFixed(1)} ${y2b.toFixed(1)}`,
    `C ${midX.toFixed(1)} ${y2b.toFixed(1)}, ${midX.toFixed(1)} ${y1b.toFixed(1)}, ${x1.toFixed(1)} ${y1b.toFixed(1)}`,
    "Z",
  ].join(" ");
  return Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
}

export function buildSvgBandPolygonPath(
  upper: Array<{ x: number; y: number }>,
  lower: Array<{ x: number; y: number }>
): SkPath {
  if (upper.length === 0 || lower.length === 0) return Skia.Path.Make();
  const all = [...upper, ...[...lower].reverse()];
  return buildSvgPolylinePath(all, true);
}
