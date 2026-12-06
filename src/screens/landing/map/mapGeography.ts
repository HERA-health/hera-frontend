import * as L from 'leaflet';
import atlas from './atlas.json';
import { nearestLongitude } from './mapCoordinates';
import type { ConsultationPoint } from '../../../services/consultationMapService';

function readLine(offsets: number[], copy: number) {
  let x = 0, y = 0;
  const line: L.LatLng[] = [];
  for (let i = 0; i < offsets.length; i += 2) {
    x += offsets[i];
    y += offsets[i + 1];
    line.push(L.latLng(y / 1000, x / 1000 + copy * 360));
  }
  return line;
}

export function addGeography(map: L.Map, dark: boolean, points: ConsultationPoint[]) {
  const root = L.layerGroup().addTo(map);
  const labels = L.layerGroup().addTo(map);
  const copies = new Map<number, L.LayerGroup>();
  const colors = dark
    ? { land: '#393d36', boundary: '#717668', water: '#263c40', river: '#4c6261', region: '#a3ab90' }
    : { land: '#f4f1e7', boundary: '#b7bdaf', water: '#d8e9e9', river: '#b7d1ce', region: '#a0aa94' };
  let currentDetail: boolean | undefined;

  function drawCopy(copy: number, detail: boolean) {
    const group = L.layerGroup();
    const polygon = (area: number[][][], style: L.PathOptions) =>
      L.polygon(area.map(rings => rings.map(line => readLine(line, copy))), { ...style, interactive: false }).addTo(group);
    const polyline = (lines: number[][], style: L.PathOptions) =>
      L.polyline(lines.map(line => readLine(line, copy)), { ...style, interactive: false }).addTo(group);
    polygon(atlas.land, { color: colors.boundary, weight: 1, fillColor: colors.land, fillOpacity: 1 });
    if (detail) {
      polyline(atlas.provinces, { color: colors.region, weight: 1, opacity: .8, dashArray: '3 3' });
      polygon(atlas.regions, { color: colors.region, weight: 1.25, opacity: .9, fill: false });
    }
    polygon(atlas.water, { stroke: false, fillColor: colors.water, fillOpacity: 1 });
    if (detail) polyline(atlas.rivers, { color: colors.river, weight: 1, opacity: .78 });
    copies.set(copy, group.addTo(root));
  }

  function draw() {
    const bounds = map.getBounds(), zoom = map.getZoom(), size = map.getSize();
    const center = map.getCenter().lng;
    const detail = zoom >= 4;
    if (currentDetail !== detail) {
      root.clearLayers(); copies.clear(); currentDetail = detail;
    }
    const centeredOverview = zoom < 3 && Math.abs(center) < 60;
    const westCopy = centeredOverview ? 0 : Math.floor((bounds.getWest() + 180) / 360);
    const eastCopy = centeredOverview ? 0 : Math.floor((bounds.getEast() + 180) / 360);
    for (const [copy, group] of copies) {
      if (copy < westCopy || copy > eastCopy) { root.removeLayer(group); copies.delete(copy); }
    }
    for (let copy = westCopy; copy <= eastCopy; copy++) if (!copies.has(copy)) drawCopy(copy, detail);

    labels.clearLayers();
    const occupied: number[][] = [[size.x - 66, 0, size.x, 160]];
    const namedPositions = new Map<string, L.Point>();
    for (const point of points) {
      const { x, y } = map.latLngToContainerPoint([point.latitude, nearestLongitude(point.longitude, center)]);
      occupied.push([x - 11, y - 11, x + 11, y + 11]);
    }
    for (const label of atlas.labels) {
      if (zoom < label.minZoom || zoom > label.maxZoom) continue;
      const location = L.latLng(label.lat, nearestLongitude(label.lng, center));
      if (!bounds.contains(location)) continue;
      const position = map.latLngToContainerPoint(location);
      const previous = namedPositions.get(label.name);
      if (previous && previous.distanceTo(position) < 70) continue;
      const { x, y } = position;
      const halfWidth = label.name.length * (label.kind === 'country' || label.kind === 'province' ? 4.65 : 3.9) + 4;
      // Move the text slightly above or below the anchor when it would obscure a consultation.
      const positions = label.kind === 'province' && zoom < 6.5 ? [y] : [y, y - 20, y + 20];
      const yLabel = positions.find(candidate => {
        const left = x - halfWidth, right = x + halfWidth, top = candidate - 8, bottom = candidate + 8;
        return left >= 2 && right <= size.x - 2 && top >= 2 && bottom <= size.y - 20 &&
          !occupied.some(b => b[0] < right && b[2] > left && b[1] < bottom && b[3] > top);
      });
      if (yLabel === undefined) continue;
      occupied.push([x - halfWidth, yLabel - 8, x + halfWidth, yLabel + 8]);
      namedPositions.set(label.name, position);
      const name = document.createElement('span');
      name.textContent = label.name;
      name.setAttribute('aria-hidden', 'true');
      const icon = L.divIcon({ className: 'cm-label cm-' + label.kind, html: name, iconSize: [0, 0], iconAnchor: [0, y - yLabel] });
      L.marker(location, { icon, interactive: false, keyboard: false, zIndexOffset: -2000 }).addTo(labels);
    }
  }
  draw();
  map.on('moveend resize', draw);
  return () => { map.off('moveend resize', draw); root.remove(); labels.remove(); };
}
