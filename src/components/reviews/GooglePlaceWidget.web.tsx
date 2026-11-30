import React, { useEffect, useRef } from 'react';
import { GOOGLE_MAPS_API_KEY, loadGoogleMapsPlacesLibrary } from '../location/googleMapsLoader';
import type { GooglePlaceWidgetProps } from './GooglePlaceWidget';
import { reserveGoogleWidget } from '../../services/googleReviewSourceService';
import { useTheme } from '../../contexts/ThemeContext';

export const googleWidgetAvailable = Boolean(GOOGLE_MAPS_API_KEY);

export function GooglePlaceWidget({ mode, value, publicSpecialistId, onError, onReady, onSelect }: GooglePlaceWidgetProps) {
  const { theme, isDark } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onError, onReady, onSelect });
  useEffect(() => { callbacks.current = { onError, onReady, onSelect }; }, [onError, onReady, onSelect]);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let disposed = false;
    const listeners = new AbortController();
    const fail = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(timer);
      listeners.abort();
      container.replaceChildren();
      callbacks.current.onError();
    };
    const timer = window.setTimeout(fail, 25000);
    void reserveGoogleWidget(value, publicSpecialistId).then(async () => {
      if (disposed) return;
      await loadGoogleMapsPlacesLibrary();
      if (disposed) return;
      const search = mode === 'search';
      const widget = document.createElement(search ? 'gmp-place-search' :
        mode === 'preview' ? 'gmp-place-details-compact' : 'gmp-place-details');
      const request = document.createElement(search ? 'gmp-place-text-search-request' : 'gmp-place-details-place-request');
      request.setAttribute(search ? 'text-query' : 'place', value);
      if (search) {
        widget.setAttribute('selectable', '');
        request.setAttribute('max-result-count', '5');
      }
      widget.style.cssText = 'display:block;width:100%;max-width:100%;max-height:560px;overflow:auto;';
      widget.append(request, document.createElement('gmp-place-name'));
      if (mode === 'reviews') {
        widget.append(document.createElement('gmp-place-rating'), document.createElement('gmp-place-reviews'));
      } else {
        widget.append(document.createElement('gmp-place-address'));
      }
      const options = { signal: listeners.signal };
      widget.addEventListener('gmp-load', () => { clearTimeout(timer); callbacks.current.onReady?.(); }, options);
      widget.addEventListener('gmp-requesterror', fail, options);
      widget.addEventListener('gmp-select', event => {
        if ('place' in event && event.place && typeof event.place === 'object' && 'id' in event.place
          && typeof event.place.id === 'string') callbacks.current.onSelect?.(event.place.id);
      }, options);
      container.replaceChildren(widget);
    }).catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timer);
      listeners.abort();
      container.replaceChildren();
    };
  }, [mode, value, publicSpecialistId]);
  const style = {
    minWidth: 0, width: '100%', colorScheme: isDark ? 'dark' : 'light',
    '--gmp-mat-font-family': theme.fontSans + ', sans-serif',
    '--gmp-mat-color-surface': theme.bgElevated,
    '--gmp-mat-color-on-surface': theme.textPrimary,
    '--gmp-mat-color-on-surface-variant': theme.textSecondary,
    '--gmp-mat-color-primary': theme.link,
  };
  return <div ref={host} style={style} />;
}
