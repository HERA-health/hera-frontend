import React, { useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useProfessionalWorkspace } from '../../contexts/ProfessionalWorkspaceContext';
import { fetchUpdates, hasImminentSession, type Update } from '../../services/productUpdates';
import { useAppAlertState } from '../common/alert';
import { PrivacyControlsVisibleContext } from '../common/PrivacyPreferences';
import { useOptionalProfessionalTour } from '../onboarding/professionalTourContext';
import { getProfessionalTourDefinition } from '../onboarding/professionalTourDefinitions';
import { hasSeenProfessionalTour } from '../onboarding/professionalTourStorage';
import { GoogleMeetInvitation } from '../professional/GoogleMeetInvitation';
import { UpdateDialog } from './UpdateDialog';

export function HomeUpdates({ userId }: { userId: string }) {
  const { homeData, homeStatus, legalNotices, updateCheck } = useProfessionalWorkspace();
  const tour = useOptionalProfessionalTour();
  const focused = useIsFocused();
  const { isVisible: alertVisible } = useAppAlertState();
  const privacyVisible = useContext(PrivacyControlsVisibleContext);
  const busy = !!(tour?.isRunning || tour?.activeTourId || legalNotices?.items.length || alertVisible || privacyVisible);
  // Only an empty response leaves room for Meet. Closing a carousel must never start another dialog.
  const [offer, setOffer] = useState<Update[] | null>(null);
  const sessionBusy = !homeData || hasImminentSession(homeData);
  const canPresent = useCallback(() => (
    !!updateCheck && !updateCheck.current.interrupted && Date.now() < updateCheck.current.deadline &&
    (Platform.OS === 'web' ? !document.hidden : AppState.currentState === 'active') &&
    !sessionBusy
  ), [updateCheck, sessionBusy]);

  useEffect(() => {
    if (!focused || busy) {
      if (updateCheck) updateCheck.current.interrupted = true;
      setOffer(null);
      return;
    }
    if (!updateCheck || updateCheck.current.checked || !homeData || homeStatus !== 'ready') return;
    let active = true;
    const check = async () => {
      if (updateCheck.current.checked || !canPresent()) return;
      updateCheck.current.checked = true;
      if (!(await hasSeenProfessionalTour(userId, getProfessionalTourDefinition('professional_home_v1')))) return;
      if (!active || !canPresent()) return;
      const offered = await fetchUpdates(true);
      if (active && canPresent()) setOffer(offered);
    };
    const timeout = setTimeout(() => { void check().catch(() => undefined); }, 450);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [userId, focused, busy, updateCheck, homeData, homeStatus, canPresent]);
  if (!focused || busy) return null;
  if (offer?.length === 0) return <GoogleMeetInvitation canPresent={canPresent} />;
  return <UpdateDialog items={offer ?? []} fromHome onClose={() => setOffer(null)} />;
}
