'use dom';

import React, { useEffect, useRef, useState } from 'react';
import type { DOMProps } from 'expo/dom';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './consultationMap.css';
import type { ConsultationPoint } from '../../../services/consultationMapService';
import { addGeography } from './mapGeography';
import { addConsultationMarkers } from './mapMarkers';
import { consultationBounds } from './mapCoordinates';

interface Props {
  points: ConsultationPoint[];
  dark: boolean;
  height: number;
  onOpenProfile: (ref: string) => Promise<void>;
  dom?: DOMProps;
}

function frameConsultations(map: L.Map, points: ConsultationPoint[]) {
  const locations = L.latLngBounds(consultationBounds(points));
  const singleLocality = locations.getSouthWest().equals(locations.getNorthEast());
  // Leave regional context around nearby consultations while keeping a worldwide set in view.
  const bounds = locations.getEast() - locations.getWest() < 30 && locations.getNorth() - locations.getSouth() < 20
    ? locations.pad(.32) : locations;
  map.fitBounds(bounds, {
    paddingTopLeft: [24, 28], paddingBottomRight: [48, 36], maxZoom: singleLocality ? 7.5 : 6,
    animate: false,
  });
}

export default function ConsultationMap({ points, dark, height, onOpenProfile }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [overview, setOverview] = useState(false);
  const [zoom, setZoom] = useState(0);
  const framedPoints = useRef(points);
  const followConsultations = useRef(true);
  const open = useRef(onOpenProfile);
  open.current = onOpenProfile;

  useEffect(() => {
    if (!container.current) return;
    const node = container.current;
    const coarse = window.matchMedia('(pointer:coarse)').matches;
    const instance = L.map(node, {
      minZoom: 0, maxZoom: 10, zoomSnap: .1, zoomControl: false, attributionControl: false,
      scrollWheelZoom: true, wheelPxPerZoomLevel: 100, dragging: !coarse, touchZoom: true, zoomAnimation: false,
      fadeAnimation: false, markerZoomAnimation: false, preferCanvas: true,
      maxBounds: [[-85.05, -360], [85.05, 360]], maxBoundsViscosity: 1,
    });
    if (coarse) node.style.touchAction = 'pan-y';
    L.control.attribution({ prefix: false }).addAttribution(
      '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a> · ' +
      '<a href="https://www.ign.es/" target="_blank" rel="noopener noreferrer">Obra derivada de BDLJE CC-BY 4.0 ign.es</a> · ' +
      '<a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a> ' +
      '(<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>)'
    ).addTo(instance);
    const updateZoom = () => setZoom(instance.getZoom());
    instance.on('zoomend', updateZoom);
    frameConsultations(instance, framedPoints.current);
    instance.on('movestart', () => { followConsultations.current = false; });
    updateZoom();
    mapRef.current = instance;
    const observer = typeof ResizeObserver === 'undefined' ? undefined :
      new ResizeObserver(() => instance.invalidateSize());
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      mapRef.current = null;
      instance.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (map && followConsultations.current && framedPoints.current !== points) {
      frameConsultations(map, points);
      followConsultations.current = true;
    }
    framedPoints.current = points;
  }, [points]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) return addGeography(map, dark, points);
  }, [dark, points]);
  useEffect(() => {
    const map = mapRef.current;
    if (map) return addConsultationMarkers(map, points, profileRef => open.current(profileRef));
  }, [points]);

  const toggleWorld = () => {
    const map = mapRef.current;
    if (!map) return;
    map.closePopup();
    if (overview) {
      frameConsultations(map, points);
      followConsultations.current = true;
    } else {
      map.fitBounds([[-60, -173], [78, 177]], { padding: [8, 8], animate: false });
      followConsultations.current = false;
    }
    setOverview(!overview);
  };
  const worldLabel = overview ? 'Volver a las consultas' : 'Ver el mundo';
  return <div className={'cm-surface' + (dark ? ' cm-dark' : '')} style={{ height }}>
    <div className="cm-map" ref={container} role="region" aria-label="Mapa mundial de consultas presenciales"
      onKeyDown={event => { if (event.key === 'Escape') mapRef.current?.closePopup(); }} />
    <div className="cm-controls" role="group" aria-label="Controles del mapa">
      <button type="button" onClick={toggleWorld} title={worldLabel} aria-label={worldLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></svg>
      </button>
      <div className="cm-zoom">
        <button type="button" onClick={() => mapRef.current?.zoomIn(1)} aria-label="Acercar" title="Acercar" disabled={zoom >= 10}>+</button>
        <button type="button" onClick={() => mapRef.current?.zoomOut(1)} aria-label="Alejar" title="Alejar" disabled={zoom <= 0}>−</button>
      </div>
    </div>
  </div>;
}
