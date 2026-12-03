import { useLayoutEffect, type RefObject } from 'react';
import { Platform } from 'react-native';

/** Keep the readable initial page until the corresponding application screen commits. */
export function usePublicHtmlReady(ready = true, scrollContainer?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !ready || typeof document === 'undefined') return;
    const initial = document.getElementById('hera-public-html');
    const scroll = initial && scrollContainer?.current ? window.scrollY : null;
    if (initial && scrollContainer?.current) {
      const container = scrollContainer.current;
      // Radio controls also work in the exported document before React mounts.
      const radios = container.querySelectorAll<HTMLInputElement>('main input[type="radio"]');
      initial.querySelectorAll<HTMLInputElement>('main input[type="radio"]').forEach((input, index) => {
        if (input.checked && radios[index]) radios[index].checked = true;
      });
      const mounted = container.querySelectorAll<HTMLDetailsElement>('details');
      initial.querySelectorAll<HTMLDetailsElement>('details').forEach((item, index) => {
        if (mounted[index]) mounted[index].open = item.open;
      });
    }
    document.getElementById('hera-public-html')?.remove();
    document.getElementById('hera-public-pending')?.remove();
    // Apply the position after the document scrollbar is removed. Otherwise the
    // temporary, narrower container can reflow and browser anchoring shifts it.
    if (scroll !== null && scrollContainer?.current) scrollContainer.current.scrollTop = scroll;
  }, [ready, scrollContainer]);
}
