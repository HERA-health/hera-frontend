import * as L from 'leaflet';
import type { ConsultationPoint } from '../../../services/consultationMapService';
import { directoryEntryHref } from '../../../services/directoryBookingService';
import { nearestLongitude } from './mapCoordinates';

function popupContent(points: ConsultationPoint[], openProfile: (ref: string) => Promise<void>) {
  const content = document.createElement('div');
  const location = document.createElement('p');
  location.className = 'cm-approximate';
  location.textContent = 'Ubicación aproximada';
  content.append(location);
  for (const point of points) {
    const row = document.createElement('div');
    row.className = 'cm-entry';
    const name = document.createElement('strong');
    const details = document.createElement('div');
    const link = document.createElement('a');
    name.textContent = point.name;
    details.textContent = [point.profession, point.city, point.country].filter(Boolean).join(' · ');
    link.href = directoryEntryHref(point.profileRef);
    link.textContent = 'Ver perfil →';
    link.setAttribute('aria-label', 'Ver perfil de ' + point.name);
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      void openProfile(point.profileRef);
    };
    row.append(name, details, link);
    content.append(row);
  }
  return content;
}

interface MarkerGroup {
  pixel: L.Point;
  locations: L.LatLng[];
  profiles: ConsultationPoint[];
}

export function addConsultationMarkers(map: L.Map, points: ConsultationPoint[], openProfile: (ref: string) => Promise<void>) {
  const layer = L.layerGroup().addTo(map);
  let selectedPopup: L.Popup | undefined;
  let previousZoom: number | undefined;
  let previousCopies = '';
  let previousDistance: number | undefined;

  function draw() {
    const zoom = map.getZoom(), center = map.getCenter().lng;
    const positions = points.map(point => L.latLng(point.latitude, nearestLongitude(point.longitude, center)));
    const copies = positions.map((p, i) => Math.round((p.lng - points[i].longitude) / 360)).join(',');
    const distance = map.getSize().x < 600 ? 28 : 23;
    if (zoom === previousZoom && copies === previousCopies && distance === previousDistance) return;
    previousZoom = zoom; previousCopies = copies;
    previousDistance = distance;
    selectedPopup?.remove();
    layer.clearLayers();
    const groups: MarkerGroup[] = [];
    for (const [i, location] of positions.entries()) {
      const pixel = map.project(location);
      const group = groups.find(candidate => candidate.pixel.distanceTo(pixel) < distance);
      if (group) {
        group.locations.push(location);
        group.profiles.push(points[i]);
      } else {
        groups.push({ pixel, locations: [location], profiles: [points[i]] });
      }
    }
    for (const group of groups) {
      const bounds = L.latLngBounds(group.locations);
      const expand = !bounds.getNorthEast().equals(bounds.getSouthWest()) && zoom < map.getMaxZoom();
      const first = group.profiles[0];
      const title = expand ? 'Acercar a las consultas de la zona' : group.profiles.length === 1
        ? first.name + ' · ' + first.city : 'Ver profesionales en esta ubicación';
      const icon = L.divIcon({ className: 'cm-marker' + (expand ? ' cm-nearby' : ''),
        html: '<span></span>', iconSize: [44, 44], iconAnchor: [22, 22] });
      const marker = L.marker(bounds.getCenter(), { icon, title, autoPanOnFocus: true }).addTo(layer);
      const element = marker.getElement();
      element?.setAttribute('aria-label', title);
      // Leaflet focuses the entire map on mousedown. Inside the landing's scroll view
      // this can move a visible marker out from under the pointer before the click.
      element?.addEventListener('mousedown', event => {
        event.stopPropagation();
        event.preventDefault();
        element.focus({ preventScroll: true });
      });
      const activate = (keyboard: boolean) => {
        if (expand) {
          const target = Math.min(map.getMaxZoom(), Math.max(zoom + 1, map.getBoundsZoom(bounds, false, L.point(110, 110))));
          map.setView(bounds.getCenter(), target, { animate: false });
          if (keyboard) {
            const next = layer.getLayers().find(item => item instanceof L.Marker && bounds.contains(item.getLatLng()));
            if (next instanceof L.Marker) next.getElement()?.focus({ preventScroll: true });
          }
          return;
        }
        const content = popupContent(group.profiles, openProfile);
        selectedPopup = L.popup({ maxWidth: 250, maxHeight: 200, offset: [0, -8],
          autoPanPaddingTopLeft: [12, 12], autoPanPaddingBottomRight: [58, 18],
          closeButton: true })
          .setLatLng(marker.getLatLng()).setContent(content);
        selectedPopup.on('remove', () => { if (element?.isConnected) element.focus({ preventScroll: true }); });
        selectedPopup.openOn(map);
        selectedPopup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Cerrar ficha de la consulta');
        if (keyboard) content.querySelector('a')?.focus({ preventScroll: true });
      };
      element?.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault(); event.stopPropagation(); activate(true);
        }
      });
      element?.addEventListener('click', event => {
        event.stopPropagation();
        activate(false);
      });
    }
  }
  draw();
  map.on('moveend resize', draw);
  return () => { map.off('moveend resize', draw); selectedPopup?.remove(); layer.remove(); };
}
