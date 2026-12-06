import type { ConsultationPoint } from '../../../services/consultationMapService';

/** Project the nearest copy of a longitude to the camera, including across the date line. */
export function nearestLongitude(longitude: number, center: number): number {
  return longitude + 360 * Math.round((center - longitude) / 360);
}

export function consultationBounds(points: ConsultationPoint[]): [[number, number], [number, number]] {
  const longitudes = points.map(p => (p.longitude + 360) % 360).sort((a, b) => a - b);
  let start = longitudes[0];
  let largestGap = -1;
  for (let i = 0; i < longitudes.length; i++) {
    const next = i + 1 < longitudes.length ? longitudes[i + 1] : longitudes[0] + 360;
    if (next - longitudes[i] > largestGap) {
      largestGap = next - longitudes[i];
      start = next % 360;
    }
  }
  const width = 360 - largestGap;
  const west = start + width / 2 > 180 ? start - 360 : start;
  let south = 90, north = -90;
  for (const point of points) {
    south = Math.min(south, point.latitude);
    north = Math.max(north, point.latitude);
  }
  return [[south, west], [north, west + width]];
}
