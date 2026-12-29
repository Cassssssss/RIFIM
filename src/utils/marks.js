// Mesures et flèches posées sur une coupe.
// Une marque = { id, tool, folder, fixed, index, points, text }. Elle appartient à une coupe : « index » dans l'axe « fixed » du volume.
// Un point = [colonne, ligne, coupe] : colonne et ligne en fraction de l'image (0 à 1). La même marque se retrouve
// donc au même endroit dans la visionneuse et dans le MPR.
import { isCtDensity } from './density';

export const TOOLS = {
  distance: { label: 'Règle', points: 2, help: "Glisse d'un point à l'autre" },
  angle: { label: 'Angle', points: 3, help: 'Trace un premier côté, puis clique au bout du second' },
  cobb: { label: 'Angle de Cobb', points: 4, help: "Trace une ligne, puis une autre : l'angle entre les deux s'affiche" },
  area: { label: 'Surface', points: 2, help: 'Glisse pour entourer une zone' },
  density: { label: 'Densité', points: 1, help: 'Clique sur un point pour lire sa valeur' },
  arrow: { label: 'Flèche', points: 2, help: 'Glisse vers ce que tu veux montrer' },
  calibrate: { label: 'Étalonner', points: 2, help: "Trace une ligne sur une longueur connue, comme l'échelle de l'image, puis écris sa longueur" }
};

const number = (value, digits = 0) => value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// ==================== GÉOMÉTRIE ====================
// Points en pixels de l'image affichée, dont les pixels sont carrés.

export const distance = ([x1, y1], [x2, y2]) => Math.hypot(x2 - x1, y2 - y1);

// Angle au sommet « vertex », de 0 à 180°.
export const angleAt = (a, vertex, b) => {
  const u = [a[0] - vertex[0], a[1] - vertex[1]];
  const v = [b[0] - vertex[0], b[1] - vertex[1]];
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI;
};

// Angle entre deux droites, quel que soit le sens dans lequel elles ont été tracées : de 0 à 90°.
export const cobbAngle = (a, b, c, d) => {
  const angle = angleAt([b[0] - a[0], b[1] - a[1]], [0, 0], [d[0] - c[0], d[1] - c[1]]);
  return Math.min(angle, 180 - angle);
};

// Valeurs dans l'ellipse inscrite entre deux coins, donnés en fraction de l'image.
export const ellipseStats = ({ columns, rows, values, slope = 1, intercept = 0 }, [[u1, v1], [u2, v2]]) => {
  const center = [(u1 + u2) / 2 * columns, (v1 + v2) / 2 * rows];
  const radius = [Math.abs(u2 - u1) / 2 * columns, Math.abs(v2 - v1) / 2 * rows];
  let count = 0;
  let sum = 0;
  let squares = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let row = Math.max(0, Math.floor(center[1] - radius[1])); row < Math.min(rows, center[1] + radius[1]); row += 1) {
    for (let column = Math.max(0, Math.floor(center[0] - radius[0])); column < Math.min(columns, center[0] + radius[0]); column += 1) {
      const x = (column + 0.5 - center[0]) / radius[0];
      const y = (row + 0.5 - center[1]) / radius[1];
      if (x * x + y * y > 1) continue;
      const value = values[row * columns + column] * slope + intercept;
      count += 1;
      sum += value;
      squares += value * value;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!count) return null;
  const mean = sum / count;
  return { mean, deviation: Math.sqrt(Math.max(0, squares / count - mean * mean)), min, max };
};

export const valueAt = ({ columns, rows, values, slope = 1, intercept = 0 }, [u, v]) => {
  const column = Math.min(columns - 1, Math.floor(u * columns));
  const row = Math.min(rows - 1, Math.floor(v * rows));
  return values[row * columns + column] * slope + intercept;
};

// ==================== TEXTE ====================

export const kindOf = (url, isDensity) => (isDensity ? (isCtDensity(url) ? 'ct' : 'signal') : 'gray');

const describeValue = (kind, value) => ({
  ct: `${number(value)} UH`,
  signal: `Signal ${number(value)}`,
  gray: `Gris ${number(value)} / 255`
}[kind]);

const describeArea = (pixels, mm) => {
  if (!mm) return `${number(pixels)} px²`;
  const area = pixels * mm * mm;
  return area < 100 ? `${number(area, 1)} mm²` : `${number(area / 100, 2)} cm²`;
};

// Lignes à écrire à côté d'une marque. « points » est en fraction de l'image.
// image = { width, height, mm, kind, grid, approximate, loading } ; mm : taille d'un pixel, inconnue sur un JPG non étalonné.
export const describeMark = (tool, points, image) => {
  const { width, height, mm, kind, grid, approximate, loading } = image;
  const at = points.map(([u, v]) => [u * width, v * height]);
  const about = approximate ? '≈ ' : '';
  if (points.length < TOOLS[tool].points) return [];
  if (tool === 'angle') return [`${about}${number(angleAt(...at), 1)}°`];
  if (tool === 'cobb') return [`${about}${number(cobbAngle(...at), 1)}°`];
  if (tool === 'distance') {
    if (loading) return ['…'];
    const length = distance(...at);
    return [about + (mm ? `${number(length * mm, 1)} mm` : `${number(length)} px`)];
  }
  if (tool === 'density') return [grid ? describeValue(kind, valueAt(grid, points[0])) : loading ? '…' : 'Valeur indisponible'];
  if (tool === 'area') {
    if (loading) return ['…'];
    const [[x1, y1], [x2, y2]] = at;
    const area = about + describeArea(Math.PI / 4 * Math.abs(x2 - x1) * Math.abs(y2 - y1), mm);
    const stats = grid && ellipseStats(grid, points);
    return stats
      ? [area, `Moyenne : ${describeValue(kind, stats.mean)} (± ${number(stats.deviation)})`, `De ${number(stats.min)} à ${number(stats.max)}`]
      : [area];
  }
  return [];
};
