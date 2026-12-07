import { useEffect, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { firebaseAuth } from '../firebase';

type Api = (path: string, body?: unknown) => Promise<any>;
export function RoomAdminPanel({ roomId, api }: { roomId: string; api: Api }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today); const [to, setTo] = useState(today);
  const [logs, setLogs] = useState<Record<string, string>[]>([]);
  const [email, setEmail] = useState(''); const [role, setRole] = useState('worker');
  const [message, setMessage] = useState(''); const [token, setToken] = useState(''); const [tokenId, setTokenId] = useState('');
  const invitePending = useRef(false);
  const [inviting, setInviting] = useState(false);
  async function invite() {
    if (invitePending.current) return;
    invitePending.current = true; setInviting(true); setMessage('');
    let linked = false;
    try {
      const invitation = await api(`/${roomId}/invitations`, { email: email.trim(), role }); linked = true;
      if (!invitation.requiresPasswordSetup) { setMessage('Conta vinculada à sala. A pessoa pode entrar usando a senha atual.'); return; }
      if (!firebaseAuth) throw new Error('Firebase não configurado.');
      await sendPasswordResetEmail(firebaseAuth, invitation.email);
      setMessage('Conta vinculada. E-mail para cadastro de senha solicitado ao Firebase.');
    } catch (failure) { setMessage(linked ? 'Conta vinculada, mas o e-mail não foi enviado. Repita o convite para tentar novamente.' : (failure as Error).message); }
    finally { invitePending.current = false; setInviting(false); }
  }
  async function run(action: () => Promise<void>) { try { setMessage(''); await action(); } catch (failure) { setMessage((failure as Error).message); } }
  useEffect(() => { void run(async () => { const result = await api(`/${roomId}/audit?from=${today}&to=${today}`); setLogs(result.items); }); }, [roomId]);
  return <details><summary>Administração da sala</summary>
    <form onSubmit={event => { event.preventDefault(); void invite(); }}>
      <label>E-mail do convite<input required type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label>Perfil<select disabled={inviting} value={role} onChange={event => setRole(event.target.value)}><option value="worker">Trabalhador</option><option value="manager">Gestor</option><option value="admin">Admin/dev</option></select></label><button disabled={inviting}>{inviting ? 'Convidando…' : 'Convidar para esta sala'}</button>
    </form>
    <p>Logs: datas em UTC, mais recentes primeiro.</p><label>De<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label><label>Até<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
    <button type="button" onClick={() => void run(async () => { const result = await api(`/${roomId}/audit?from=${from}&to=${to}`); setLogs(result.items); if (result.truncated) setMessage('Exibindo os 500 registros mais recentes. Reduza o intervalo para ver mais.'); })}>Consultar logs</button>
    <ul>{logs.map(log => <li key={log.id}>{log.at} · {log.action} · {log.actorId} · {log.source}</li>)}</ul>
    <button type="button" onClick={() => void run(async () => { const result = await api(`/${roomId}/integration-tokens`, {}); setToken(result.token); setTokenId(result.tokenId); setMessage(`Token válido até ${result.expiresAt}. Guarde no cofre do Muse.`); })}>Gerar token do Muse</button>
    {token && <><p>Copie agora. Este segredo não será salvo no navegador.</p><textarea aria-label="Token do Muse" readOnly value={token} /><button type="button" onClick={() => void run(async () => { await api(`/${roomId}/integration-tokens/${tokenId}/revoke`, {}); setToken(''); setMessage('Token revogado.'); })}>Revogar token</button></>}
    {message && <p role="status">{message}</p>}
  </details>;
}
