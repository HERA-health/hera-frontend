import React, { lazy, Suspense } from 'react';
import { Platform } from 'react-native';
import type FlagImage from './FlagImage';

// Keep the full set of SVGs out of the web entry bundles. Each caller already
// reserves the flag's dimensions and displays the accessible name separately.
const Image: typeof FlagImage = Platform.OS === 'web'
  ? lazy(() => import('./FlagImage').catch(() => ({ default: () => null })))
  : require('./FlagImage').default;

export function DeferredFlagImage({ code }: { code: string }) {
  return <Suspense fallback={null}><Image code={code} /></Suspense>;
}
