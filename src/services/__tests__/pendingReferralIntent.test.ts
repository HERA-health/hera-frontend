jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getPendingClinicIntent, rememberClinicIntent, clearPendingClinicIntent } from '../pendingReferralIntent';
import { getPendingContinuityIntent, rememberContinuityIntent, clearPendingContinuityIntent, captureReferralUrl, clearPendingReferralIntent, clearPendingCollaborationIntent, getReferralGuestToken, getPendingCollaborationIntent, getPendingReferralIntent, rememberCollaborationIntent, rememberReferralIntent } from '../pendingReferralIntent';

describe('private navigation after authentication', () => {
  beforeEach(async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
    jest.mocked(AsyncStorage.setItem).mockResolvedValue();
    jest.mocked(AsyncStorage.removeItem).mockResolvedValue();
    await clearPendingReferralIntent(); await clearPendingCollaborationIntent(); await clearPendingContinuityIntent(); await clearPendingClinicIntent(); jest.clearAllMocks();
  });
  it('removes guest credentials from both web and native URLs and never persists them', async () => {
    const token = 'a'.repeat(64);
    expect(captureReferralUrl(`https://example.invalid/derivaciones/r1?token=${token}`)).toBe('https://example.invalid/derivaciones/r1');
    expect(getReferralGuestToken('r1')).toBe(token);
    expect(captureReferralUrl(`hera://derivaciones/r2?token=${token}`)).toBe('hera://derivaciones/r2');
    await rememberReferralIntent('r2');
    expect(JSON.stringify(jest.mocked(AsyncStorage.setItem).mock.calls)).not.toContain(token);
    expect(await getPendingReferralIntent()).toBe('r2');
  });
  it('mantiene solo la referencia a la reasignación después del registro de paciente', async () => {
    await rememberContinuityIntent('case-one');
    expect(await getPendingCollaborationIntent()).toBeUndefined();
    expect(await getPendingReferralIntent()).toBeUndefined();
    expect(await getPendingContinuityIntent()).toBe('case-one');
    await clearPendingContinuityIntent();
    expect(await getPendingContinuityIntent()).toBeUndefined();
  });
  it('restores the appropriate route from storage and expires abandoned navigation', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(JSON.stringify({ route: 'Collaborations', id: 'agreement', expiresAt: Date.now() + 10000 }));
    expect(await getPendingReferralIntent()).toBeUndefined();
    expect(await getPendingCollaborationIntent()).toEqual({id:'agreement'});
    await clearPendingCollaborationIntent();
    await rememberCollaborationIntent('new-agreement');
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 60000);
    expect(await getPendingCollaborationIntent()).toBeUndefined(); now.mockRestore();
  });
  it('restores a specific split from storage and discards unrelated link parameters', async () => {
    const target = {id:'agreement',tab:'patients',versionId:'v2'};
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(JSON.stringify({
      route:'Collaborations', expiresAt:Date.now()+10000, ...target, token:'never-forward',
    }));
    expect(await getPendingCollaborationIntent()).toEqual(target);
    await rememberCollaborationIntent('agreement', {tab:'periods',periodId:'p1'});
    expect(await getPendingCollaborationIntent()).toEqual({id:'agreement',tab:'periods',periodId:'p1'});
  });
  it('keeps the clinic and section, then clears the redirect', async () => {
    await rememberClinicIntent({clinicId:'clinic-1', section:'finance'});
    expect(await getPendingClinicIntent()).toEqual({clinicId:'clinic-1', section:'finance'});
    expect(await getPendingCollaborationIntent()).toBeUndefined();
    await clearPendingClinicIntent();
    expect(await getPendingClinicIntent()).toBeUndefined();
    await rememberClinicIntent(undefined);
    expect(await getPendingClinicIntent()).toEqual({});
  });
  it('rejects invalid clinic identifiers and invalid stored tabs', async () => {
    await rememberClinicIntent({clinicId:'../another?token=secret'});
    expect(await getPendingClinicIntent()).toBeUndefined();
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(JSON.stringify({
      route:'Collaborations', id:'ref',tab:'https://example.invalid',expiresAt:Date.now()+10000,
    }));
    expect(await getPendingCollaborationIntent()).toBeUndefined();
  });
});
