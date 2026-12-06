import getEnvVars from '../config/api';

export async function sendProfessionalContact(payload: {
  name: string;
  email: string;
  message: string;
  requestId: string;
}): Promise<'sent' | 'invalid' | 'rate-limited' | 'unavailable'> {
  const { apiUrl } = getEnvVars();
  const response = await fetch(`${apiUrl.replace(/\/$/, '')}/professional-contact`, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify(payload),
  });
  if (response.status === 204) return 'sent';
  if (response.status === 400) return 'invalid';
  if (response.status === 429) return 'rate-limited';
  return 'unavailable';
}
