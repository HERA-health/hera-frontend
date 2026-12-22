jest.mock('../api', () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
    defaults: {
      baseURL: 'http://localhost:3000/api',
      headers: {
        common: {},
      },
    },
  },
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(),
}));

import { api } from '../api';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import {
  addFavoriteSpecialist,
  getFavoriteSpecialistStatus,
  getFeaturedSpecialists,
  getMatchedSpecialists,
  getAllSpecialists,
  getPublicSpecialistDetails,
  getSpecialistDetails,
  SpecialistDetailsError,
  getPublicSpecialistDirectory,
  invalidateSpecialistsCache,
  getSpecialistPersonalization,
  mapSpecialistToProfile,
  normalizeSpecialistLanguages,
  mapPublicSpecialistToProfile,
  openPublicCertificateDocument,
  removeFavoriteSpecialist,
  resolveSpecialistAvatar,
  resolvePublicSpecialistDocumentUrl,
  type SpecialistData,
  type PublicSpecialistProfileData,
} from '../specialistsService';

const mockedApi = api as jest.Mocked<typeof api>;

test('modality uses the validated search endpoint with the other selected filters', async () => {
  mockedApi.post.mockResolvedValueOnce({ data: { data: [] } });
  const filters = { modality: 'PHONE_CALL' as const, maxPrice: 60, minRating: 4 };
  await expect(getAllSpecialists(filters)).resolves.toEqual([]);
  expect(mockedApi.post).toHaveBeenLastCalledWith('/specialists/search', filters);
});

test('refreshing recommendations does not invalidate other discovery reads or send client options to the server', async () => {
  invalidateSpecialistsCache();
  mockedApi.get.mockReset();
  const {getSpecialistDiscoveryRevision} = require('../../utils/specialistDiscoveryRevision');
  const revision = getSpecialistDiscoveryRevision();
  mockedApi.get.mockResolvedValue({data:{data:{specialists:[],hasCompletedQuestionnaire:true}}});
  await getMatchedSpecialists();
  await getMatchedSpecialists({forceRefresh:true});
  expect(mockedApi.get).toHaveBeenCalledTimes(2);
  expect(mockedApi.get).toHaveBeenLastCalledWith('/specialists/matched/for-me',{timeout:15000});
  expect(getSpecialistDiscoveryRevision()).toBe(revision);
  invalidateSpecialistsCache();
});

test('targeted matching retry bypasses both caches and earlier responses cannot replace it', async () => {
  invalidateSpecialistsCache();
  mockedApi.get.mockReset();
  const old = {specialists: [], hasCompletedQuestionnaire: true, needsClarification: true};
  const fresh = {...old, needsClarification: false};
  let finish!: (value: unknown) => void;
  mockedApi.get.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
  const pending = getMatchedSpecialists();
  mockedApi.get.mockResolvedValueOnce({data: {data: fresh}});
  await expect(getMatchedSpecialists({prioritizeAvailabilityFor: 'last-pro'})).resolves.toEqual(fresh);
  expect(mockedApi.get).toHaveBeenLastCalledWith('/specialists/matched/for-me', {timeout: 15000, params: {prioritizeAvailabilityFor: 'last-pro'}});
  finish({data: {data: old}});
  await pending;
  await expect(getMatchedSpecialists()).resolves.toEqual(fresh);
  expect(mockedApi.get).toHaveBeenCalledTimes(2);
  invalidateSpecialistsCache();
});
const mockedWebBrowser = jest.mocked(WebBrowser);

describe('authenticated specialist profile errors', () => {
  it.each([401, 403, 404, 410, 503])('preserves HTTP %s for access loss and refresh handling', async status => {
    mockedApi.get.mockRejectedValueOnce({ isAxiosError: true, response: { status, data: { message: 'No disponible' } } });
    await expect(getSpecialistDetails('one')).rejects.toMatchObject({ name: 'SpecialistDetailsError', status });
  });

  it('recognizes session expiry after the API interceptor has attempted refresh', async () => {
    mockedApi.get.mockRejectedValueOnce(Object.assign(new Error('Sesión caducada'), { code: 'SESSION_EXPIRED' }));
    await expect(getSpecialistDetails('one')).rejects.toEqual(new SpecialistDetailsError('Sesión caducada', 401));
  });
});

describe('specialistsService personalization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    invalidateSpecialistsCache();
  });

  it('loads private specialist personalization from the client endpoint', async () => {
    const payload = {
      primarySpecialist: null,
      favoriteSpecialists: [],
      favoriteSpecialistIds: ['spec-1'],
    };
    mockedApi.get.mockResolvedValue({
      data: {
        success: true,
        data: payload,
      },
    });

    await expect(getSpecialistPersonalization()).resolves.toEqual(payload);
    expect(mockedApi.get).toHaveBeenCalledWith('/specialists/me/personalization');
  });

  it('loads the minimal favorite state for a specialist', async () => {
    mockedApi.get.mockResolvedValue({
      data: { success: true, data: { isFavorite: true } },
    });

    await expect(getFavoriteSpecialistStatus('spec/1')).resolves.toBe(true);
    expect(mockedApi.get).toHaveBeenCalledWith('/specialists/spec%2F1/favorite');
  });
  it('favorites and unfavorites specialists through protected endpoints', async () => {
    mockedApi.post.mockResolvedValue({ data: { success: true } });
    mockedApi.delete.mockResolvedValue({ data: { success: true } });

    await addFavoriteSpecialist('spec-1');
    await removeFavoriteSpecialist('spec-1');

    expect(mockedApi.post).toHaveBeenCalledWith('/specialists/spec-1/favorite');
    expect(mockedApi.delete).toHaveBeenCalledWith('/specialists/spec-1/favorite');
  });

  it('sends professional type filters to the public specialists endpoint', async () => {
    mockedApi.get.mockResolvedValue({
      data: {
        success: true,
        data: [],
      },
    });

    await expect(getAllSpecialists({ professionalType: 'PSYCHIATRIST' })).resolves.toEqual([]);

    expect(mockedApi.get).toHaveBeenCalledWith('/specialists?professionalType=PSYCHIATRIST');
  });

  it('loads the compact featured specialist payload without requesting the full directory', async () => {
    const payload = [{
      id: 'featured-1',
      name: 'Dra. Elena',
      avatar: null,
      specialization: 'Psicología sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH' as const,
      professionalTypeLabel: 'Psicóloga sanitaria',
      pricePerSession: 80,
      offersOnline: true,
      offersInPerson: false,
      yearsInPractice: 8,
      gradientId: 'salvia-lavanda',
      rating: 4.8,
      reviewCount: 15,
    }];
    mockedApi.get.mockResolvedValue({ data: { success: true, data: payload } });

    await expect(getFeaturedSpecialists()).resolves.toEqual(payload);

    expect(mockedApi.get).toHaveBeenCalledWith('/specialists/featured');
    expect(mockedApi.get).not.toHaveBeenCalledWith('/specialists');
  });

  it('coalesces identical public requests in flight without caching resolved responses', async () => {
    const payload = {
      items: [],
      page: 1,
      pageSize: 12,
      total: 0,
      hasMore: false,
    };
    let resolveRequest: ((value: { data: { success: boolean; data: typeof payload } }) => void) | undefined;
    const pendingRequest = new Promise<{ data: { success: boolean; data: typeof payload } }>((resolve) => {
      resolveRequest = resolve;
    });
    mockedApi.get.mockReturnValueOnce(pendingRequest);

    const first = getPublicSpecialistDirectory({ page: 1 });
    const second = getPublicSpecialistDirectory({ page: 1 });

    expect(mockedApi.get).toHaveBeenCalledTimes(1);
    resolveRequest?.({ data: { success: true, data: payload } });
    await expect(Promise.all([first, second])).resolves.toEqual([payload, payload]);

    mockedApi.get.mockResolvedValueOnce({ data: { success: true, data: payload } });
    await expect(getPublicSpecialistDirectory({ page: 1 })).resolves.toEqual(payload);
    expect(mockedApi.get).toHaveBeenCalledTimes(2);
  });

  it('loads public details from the visibility-safe endpoint and maps hidden reviews explicitly', async () => {
    const payload: PublicSpecialistProfileData = {
      id: 'public-1',
      isPubliclyListed: false,
      specialization: 'Psicología sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH',
      professionalTypeLabel: 'Psicólogo/a sanitario/a',
      description: 'Perfil profesional',
      pricePerSession: 70,
      rating: null,
      reviewCount: null,
      combinedReviews: { rating: 4.7, reviewCount: 19 },
      reviewSources: [{ provider: 'GOOGLE', url: 'https://maps.app.goo.gl/example',
        rating: 4.7, reviewCount: 19, declaredAt: '2026-03-19T10:00:00Z' }],
      firstVisitFree: false,
      avatar: 'https://example.com/avatar.jpg',
      user: { name: 'Elena', avatar: null },
      offersOnline: true,
      offersInPerson: false,
      matchingProfile: { specialties: ['anxiety'] },
      reviews: [],
    };
    mockedApi.get.mockResolvedValue({ data: { success: true, data: payload } });

    const result = await getPublicSpecialistDetails('public-1');
    const mapped = mapPublicSpecialistToProfile(result);

    expect(mockedApi.get).toHaveBeenCalledWith('/specialists/public/public-1');
    expect(result).not.toHaveProperty('userId');
    expect(mapped.rating).toBe(0);
    expect(mapped.reviewCount).toBe(0);
    expect(mapped.combinedReviews).toBeUndefined();
    expect(mapped.reviewSources).toEqual([]);
    const visible = mapPublicSpecialistToProfile({ ...payload, rating: 0, reviewCount: 0 });
    expect(visible.combinedReviews).toEqual(payload.combinedReviews);
    expect(visible.reviewSources).toEqual(payload.reviewSources);
    expect(mapped.isPubliclyListed).toBe(false);
  });

  it('coalesces public profile reads in flight, then revalidates instead of caching', async () => {
    const payload = { id: 'public-1' };
    let resolve: (value: { data: { success: boolean; data: typeof payload } }) => void = () => undefined;
    mockedApi.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const first = getPublicSpecialistDetails('public-1');
    const second = getPublicSpecialistDetails(' public-1 ');
    expect(mockedApi.get).toHaveBeenCalledTimes(1);
    resolve({ data: { success: true, data: payload } });
    await expect(Promise.all([first, second])).resolves.toEqual([payload, payload]);
    mockedApi.get.mockResolvedValueOnce({ data: { success: true, data: payload } });
    await getPublicSpecialistDetails('public-1');
    expect(mockedApi.get).toHaveBeenCalledTimes(2);
  });

  it('preserves a withdrawn profile status and allows a fresh retry after failure', async () => {
    mockedApi.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 404, data: { error: 'Specialist not found' } },
    });
    await expect(getPublicSpecialistDetails('withdrawn')).rejects.toMatchObject({ status: 404 });
    mockedApi.get.mockResolvedValueOnce({ data: { success: true, data: { id: 'withdrawn' } } });
    await expect(getPublicSpecialistDetails('withdrawn')).resolves.toEqual({ id: 'withdrawn' });
    expect(mockedApi.get).toHaveBeenCalledTimes(2);
  });

  it('serializes age and experience in both directory transports', async () => {
    const result = {items: [], page: 1, pageSize: 12, total: 0, hasMore: false};
    mockedApi.get.mockResolvedValue({data: {success: true, data: result}});
    mockedApi.post.mockResolvedValue({data: {success: true, data: result}});
    await getPublicSpecialistDirectory({minExperienceYears: 5, minAge: 0, maxAge: 55});
    expect(mockedApi.get).toHaveBeenLastCalledWith('/specialists/directory?minExperienceYears=5&minAge=0&maxAge=55');
    await getPublicSpecialistDirectory({religion: 'catholic', minExperienceYears: 5, minAge: 35, maxAge: 55});
    expect(mockedApi.post).toHaveBeenLastCalledWith('/specialists/directory/search', expect.objectContaining({minExperienceYears: 5, minAge: 35, maxAge: 55}));
  });

  it('requests only the selected public directory page and filters', async () => {
    const payload = {
      items: [],
      page: 2,
      pageSize: 12,
      total: 12,
      hasMore: false,
    };
    mockedApi.get.mockResolvedValue({ data: { success: true, data: payload } });

    await expect(getPublicSpecialistDirectory({
      q: 'ansiedad',
      professionalType: 'PSYCHIATRIST',
      modality: 'ONLINE',
      specialties: ['anxiety', 'depression'],
      approaches: ['cbt', 'emdr'],
      minRating: 4.5,
      maxPrice: 60,
      sort: 'RATING_DESC',
      page: 2,
    })).resolves.toEqual(payload);

    expect(mockedApi.get).toHaveBeenCalledWith(
      '/specialists/directory?q=ansiedad&professionalType=PSYCHIATRIST&modality=ONLINE&specialty=anxiety&specialty=depression&approach=cbt&approach=emdr&minRating=4.5&maxPrice=60&sort=RATING_DESC&page=2'
    );
  });

  it('does not invent an online modality when the public profile exposes none', () => {
    const specialist = mapSpecialistToProfile({
      id: 'specialist-1',
      userId: 'user-1',
      specialization: 'Psicología sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH',
      professionalTypeLabel: 'Psicólogo/a sanitario/a',
      description: 'Bio profesional',
      pricePerSession: 80,
      rating: 4.9,
      reviewCount: 12,
      firstVisitFree: false,
      avatar: null,
      user: { name: 'Dra. Elena' },
      offersOnline: false,
      offersInPerson: false,
      matchingProfile: {},
    } satisfies SpecialistData);

    expect(specialist.sessionTypes).toEqual([]);
  });

  it('maps canonical user avatar before the legacy specialist avatar', () => {
    const specialist = mapSpecialistToProfile({
      id: 'specialist-avatar',
      userId: 'user-avatar',
      specialization: 'Psicologia sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH',
      professionalTypeLabel: 'Psicologo/a sanitario/a',
      description: 'Bio profesional',
      pricePerSession: 80,
      rating: 4.9,
      reviewCount: 12,
      firstVisitFree: false,
      avatar: 'https://cdn.example.com/legacy-avatar.jpg',
      user: {
        name: 'Dra. Elena',
        avatar: 'https://cdn.example.com/user-avatar.jpg',
      },
      offersOnline: true,
      offersInPerson: false,
      matchingProfile: {},
    } satisfies SpecialistData);

    expect(specialist.avatar).toBe('https://cdn.example.com/user-avatar.jpg');
  });

  it('falls back to the legacy specialist avatar when user avatar is missing', () => {
    const specialist = {
      id: 'specialist-legacy-avatar',
      userId: 'user-legacy-avatar',
      specialization: 'Psicologia sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH',
      professionalTypeLabel: 'Psicologo/a sanitario/a',
      description: 'Bio profesional',
      pricePerSession: 80,
      rating: 4.9,
      reviewCount: 12,
      firstVisitFree: false,
      avatar: 'https://cdn.example.com/legacy-avatar.jpg',
      user: {
        name: 'Dra. Elena',
        avatar: null,
      },
      offersOnline: true,
      offersInPerson: false,
      matchingProfile: {},
    } satisfies SpecialistData;

    expect(resolveSpecialistAvatar(specialist)).toBe('https://cdn.example.com/legacy-avatar.jpg');
    expect(mapSpecialistToProfile(specialist).avatar).toBe('https://cdn.example.com/legacy-avatar.jpg');
  });

  it('maps public certificate document metadata for the profile experience section', () => {
    const specialist = mapSpecialistToProfile({
      id: 'specialist-certificates',
      userId: 'user-certificates',
      specialization: 'Psicología sanitaria',
      professionalType: 'PSYCHOLOGIST_HEALTH',
      professionalTypeLabel: 'Psicólogo/a sanitario/a',
      description: 'Bio profesional',
      pricePerSession: 80,
      rating: 4.9,
      reviewCount: 12,
      firstVisitFree: false,
      avatar: null,
      user: { name: 'Dra. Elena' },
      offersOnline: true,
      offersInPerson: false,
      matchingProfile: {},
      certificates: [{
        id: 'cert-1',
        name: 'Máster clínico',
        issuer: 'Universidad',
        validUntil: null,
        educationId: 'edu-1',
        mimeType: 'image/png',
        documentUrl: '/api/specialists/specialist-certificates/certificates/cert-1/document',
        previewUrl: '/api/specialists/specialist-certificates/certificates/cert-1/document',
      }],
    } satisfies SpecialistData);

    expect(specialist.certifications).toEqual([{
      id: 'cert-1',
      name: 'Máster clínico',
      issuer: 'Universidad',
      validUntil: null,
      educationId: 'edu-1',
      mimeType: 'image/png',
      documentUrl: 'http://localhost:3000/api/specialists/specialist-certificates/certificates/cert-1/document',
      previewUrl: 'http://localhost:3000/api/specialists/specialist-certificates/certificates/cert-1/document',
    }]);
  });

  it('resolves relative public document URLs against the API origin', () => {
    expect(resolvePublicSpecialistDocumentUrl('/api/specialists/spec-1/certificates/cert-1/document'))
      .toBe('http://localhost:3000/api/specialists/spec-1/certificates/cert-1/document');
  });

  it('opens public certificates directly without downloading them as blobs', async () => {
    const originalPlatform = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    mockedWebBrowser.openBrowserAsync.mockResolvedValue(
      { type: 'cancel' } as Awaited<ReturnType<typeof WebBrowser.openBrowserAsync>>
    );

    try {
      await openPublicCertificateDocument(
        'spec-1',
        'cert-1',
        'application/pdf',
        '/api/specialists/spec-1/certificates/cert-1/document'
      );
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
    }

    expect(mockedApi.get).not.toHaveBeenCalled();
    expect(mockedWebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      'http://localhost:3000/api/specialists/spec-1/certificates/cert-1/document'
    );
  });
});


describe('profile discovery filter transport', () => {
  beforeEach(() => { jest.clearAllMocks(); invalidateSpecialistsCache(); });
  it('shares concurrent POST directory reads without caching sensitive filters or failed requests', async () => {
    const payload = { items: [], total: 0, page: 1, pageSize: 12, hasMore: false };
    let resolve: (value: { data: { data: typeof payload } }) => void = () => { throw new Error('not started'); };
    mockedApi.post.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const filters = { religion: 'catholic', language: 'arabic' };
    const first = getPublicSpecialistDirectory(filters);
    const second = getPublicSpecialistDirectory({ ...filters });
    expect(mockedApi.post).toHaveBeenCalledTimes(1);
    resolve({ data: { data: payload } });
    await expect(Promise.all([first, second])).resolves.toEqual([payload, payload]);
    mockedApi.post.mockRejectedValueOnce(new Error('temporary failure'));
    await expect(getPublicSpecialistDirectory(filters)).rejects.toThrow();
    mockedApi.post.mockResolvedValueOnce({ data: { data: payload } });
    await expect(getPublicSpecialistDirectory(filters)).resolves.toEqual(payload);
    expect(mockedApi.post).toHaveBeenCalledTimes(3);
    expect(mockedApi.get).not.toHaveBeenCalled();
  });

  it('shares concurrent advanced searches and revalidates their results', async () => {
    let resolve: (value: { data: { data: SpecialistData[] } }) => void = () => { throw new Error('not started'); };
    mockedApi.post.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const filters = { specialties: ['anxiety'] };
    const first = getAllSpecialists(filters);
    const second = getAllSpecialists(filters);
    expect(mockedApi.post).toHaveBeenCalledTimes(1);
    resolve({ data: { data: [] } });
    await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
    mockedApi.post.mockResolvedValueOnce({ data: { data: [] } });
    await getAllSpecialists(filters);
    expect(mockedApi.post).toHaveBeenCalledTimes(2);
  });
  it('sends religion only in POST bodies and does not reuse cached results', async () => {
    mockedApi.post.mockResolvedValue({ data: { success: true, data: { items: [], total: 0, page: 1, pageSize: 12, hasMore: false } } });
    await getPublicSpecialistDirectory({ language: 'arabic', religion: 'catholic', specialties: ['anxiety'] });
    expect(mockedApi.get).not.toHaveBeenCalled();
    expect(mockedApi.post).toHaveBeenCalledWith('/specialists/directory/search', { language: 'arabic', religion: 'catholic', specialty: ['anxiety'], approach: undefined });
    await getPublicSpecialistDirectory({ language: 'arabic', religion: 'catholic' });
    expect(mockedApi.post).toHaveBeenCalledTimes(2);
    mockedApi.post.mockResolvedValue({ data: { success: true, data: [] } });
    await getAllSpecialists({ language: 'arabic', religion: 'catholic' });
    expect(mockedApi.post).toHaveBeenLastCalledWith('/specialists/search', { language: 'arabic', religion: 'catholic' });
  });
  it('keeps language-only searches available over GET', async () => {
    mockedApi.get.mockResolvedValue({ data: { success: true, data: [] } });
    await getAllSpecialists({ language: 'arabic' });
    expect(mockedApi.get).toHaveBeenCalledWith('/specialists?language=arabic');
  });
});

 test('preserves an English-only declaration instead of inventing Spanish', () => {
  expect(normalizeSpecialistLanguages(['english'])).toEqual(['english']);
});

describe('discovery invalidation races', () => {
 beforeEach(() => {jest.clearAllMocks(); invalidateSpecialistsCache();});
 it('does not resurrect a response that began before withdrawal', async () => {
   let finish: (value: {data:{success:boolean;data:SpecialistData[]}}) => void = () => {throw new Error('Not started');};
   mockedApi.get.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
   const beforeWithdrawal=getAllSpecialists();
   invalidateSpecialistsCache();
   finish({data:{success:true,data:[]}});
   await beforeWithdrawal;
   mockedApi.get.mockResolvedValueOnce({data:{success:true,data:[]}});
   await getAllSpecialists();
   expect(mockedApi.get).toHaveBeenCalledTimes(2);
 });
 it('an old request does not remove the newer in-flight request', async () => {
   let finishOld: (value: {data:{success:boolean;data:SpecialistData[]}}) => void = () => {throw new Error('Not started');};
   let finishNew: typeof finishOld = () => {throw new Error('Not started');};
   mockedApi.get.mockReturnValueOnce(new Promise(resolve=>{finishOld=resolve;}));
   const old=getAllSpecialists();
   invalidateSpecialistsCache();
   mockedApi.get.mockReturnValueOnce(new Promise(resolve=>{finishNew=resolve;}));
   const current=getAllSpecialists();
   finishOld({data:{success:true,data:[]}}); await old;
   const coalesced=getAllSpecialists();
   expect(mockedApi.get).toHaveBeenCalledTimes(2);
   finishNew({data:{success:true,data:[]}});
   await Promise.all([current,coalesced]);
 });
});
