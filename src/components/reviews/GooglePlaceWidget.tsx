export interface GooglePlaceWidgetProps {
  mode: 'search' | 'preview' | 'reviews';
  publicSpecialistId?: string;
  value: string;
  onReady?: () => void;
  onError: () => void;
  onSelect?: (placeId: string) => void;
}

// Native clients use the Maps link. Expo selects the official widget on web.
export const googleWidgetAvailable = false;
export function GooglePlaceWidget(_props: GooglePlaceWidgetProps) { return null; }
