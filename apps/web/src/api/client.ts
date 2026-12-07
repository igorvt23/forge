import type { User } from 'firebase/auth';
export async function apiRequest(user: Pick<User, 'getIdToken'>, path: string, body?: unknown) {
  const token = await user.getIdToken();
  const response = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/v1${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => { throw new Error('A API retornou uma resposta inválida. Confira se ela está iniciada.'); });
  if (!response.ok) throw new Error(payload.message ?? 'Não foi possível processar a operação.');
  return payload;
}
