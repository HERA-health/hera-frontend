jest.mock('../api', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));
import { api } from '../api';
import type { ProfessionalHomeData } from '../dashboardService';
import { fetchUpdates, hasImminentSession, updateSubscription } from '../productUpdates';

const mock = api as jest.Mocked<typeof api>;
const now = Date.parse('2026-07-01T10:00:00Z');
const appointment = (minutes: number, extra: Record<string, unknown> = {}) => ({
  startsAt: new Date(now + minutes * 60000).toISOString(),
  durationMinutes: 50,
  status: 'CONFIRMED',
  canJoinVideo: false,
  inProgress: false,
  ...extra,
});
const home = (nextSession: unknown, ...sessions: unknown[]) =>
  ({ nextSession, today: { sessions } }) as ProfessionalHomeData;

it('leaves room for an active session or a start in ten minutes', () => {
  expect(hasImminentSession(home(appointment(11)), now)).toBe(false);
  expect(hasImminentSession(home(appointment(10)), now)).toBe(true);
  expect(hasImminentSession(home(null, appointment(-40)), now)).toBe(true);
  expect(hasImminentSession(home(appointment(25, { canJoinVideo: true })), now)).toBe(true);
  expect(hasImminentSession(home(null, appointment(2, { status: 'CANCELLED' })), now)).toBe(false);
  expect(hasImminentSession(home(null, appointment(-60)), now)).toBe(false);
});

it('keeps viewing history independent from reserving an offer', async () => {
  mock.get.mockResolvedValueOnce({ data: [] });
  await expect(fetchUpdates()).resolves.toEqual([]);
  expect(mock.post).not.toHaveBeenCalled();
  mock.post.mockResolvedValueOnce({ data: [] });
  await expect(fetchUpdates(true)).resolves.toEqual([]);
  expect(mock.post).toHaveBeenCalledWith(expect.stringContaining('/product-updates/offer'));
});

it('skips unknown destinations and external image URLs', async () => {
  const valid = {
    id: 'one',
    title: 'Título',
    summary: 'Info',
    target: 'reviews',
    image: 'demo.png',
    alt: 'Demo',
    publishedAt: new Date(now).toISOString(),
    unread: true,
  };
  mock.get.mockResolvedValueOnce({ data: [valid] });
  await expect(fetchUpdates()).resolves.toEqual([valid]);
  for (const entry of [
    { ...valid, image: 'https://example.test/a.png' },
    { ...valid, target: 'other' },
  ]) {
    mock.get.mockResolvedValueOnce({ data: [entry, valid] });
    await expect(fetchUpdates()).resolves.toEqual([valid]);
  }
});

it('persists an explicit newsletter opt-out', async () => {
  mock.put.mockResolvedValueOnce({ data: { subscribed: false } });
  await expect(updateSubscription(false)).resolves.toBe(false);
  expect(mock.put).toHaveBeenCalledWith('/product-updates/subscription', { subscribed: false });
});
