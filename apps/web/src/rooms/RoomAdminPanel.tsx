import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { firebaseAuth } from '../firebase';
import { Icon } from '../components/Icon';
import { actionLabel, actorLabel, auditCsv, auditDetails, filterAudit, formatUtc, roleLabels, shiftDay, type AuditKind, type AuditRecord } from './audit';

type Api = (path: string, body?: unknown) => Promise<any>;
interface Member { uid: string; role: string; name: string | null; email: string | null }
interface TokenInfo { tokenId: string; expiresAt: string; revoked: boolean }

const presets = [
  { id: 'today', label: 'Hoje', days: 0 },
  { id: '7d', label: '7 dias', days: 6 },
  { id: '30d', label: '30 dias', days: 29 },
] as const;

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

function Feedback({ message, tone = 'info' }: { message: string; tone?: 'info' | 'error' }) {
  if (!message) return null;
  return <p className={`inline-feedback is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{message}</p>;
}

function InviteSection({ roomId, api, onInvited }: { roomId: string; api: Api; onInvited: () => void }) {
  const [email, setEmail] = useState(''); const [role, setRole] = useState('worker');
  const [message, setMessage] = useState(''); const [tone, setTone] = useState<'info' | 'error'>('info');
  const pending = useRef(false); const [inviting, setInviting] = useState(false);
  async function invite() {
    if (pending.current) return;
    pending.current = true; setInviting(true); setMessage('');
    let linked = false;
    try {
      const invitation = await api(`/${roomId}/invitations`, { email: email.trim(), role }); linked = true;
      onInvited();
      if (!invitation.requiresPasswordSetup) { setTone('info'); setMessage('Conta vinculada à sala. A pessoa pode entrar usando a senha atual.'); setEmail(''); return; }
      if (!firebaseAuth) throw new Error('Firebase não configurado.');
      await sendPasswordResetEmail(firebaseAuth, invitation.email);
      setTone('info'); setMessage('Conta vinculada. E-mail para cadastro de senha solicitado ao Firebase.'); setEmail('');
    } catch (failure) {
      setTone('error');
      setMessage(linked ? 'Conta vinculada, mas o e-mail não foi enviado. Repita o convite para tentar novamente.' : (failure as Error).message);
    } finally { pending.current = false; setInviting(false); }
  }
  return <form className="admin-invite-form" onSubmit={event => { event.preventDefault(); void invite(); }}>
    <label className="field">E-mail do convite<input required type="email" autoComplete="off" placeholder="pessoa@empresa.com" disabled={inviting} value={email} onChange={event => setEmail(event.target.value)} /></label>
    <label className="field">Perfil<select disabled={inviting} value={role} onChange={event => setRole(event.target.value)}><option value="worker">Trabalhador</option><option value="manager">Gestor</option><option value="admin">Admin/dev</option></select></label>
    <button className="button button-primary" disabled={inviting}>{inviting ? 'Convidando…' : 'Convidar para esta sala'}</button>
    <Feedback message={message} tone={tone} />
  </form>;
}

function MembersSection({ roomId, api, version }: { roomId: string; api: Api; version: number }) {
  const [members, setMembers] = useState<Member[] | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api(`/${roomId}/members`).then(result => { if (!cancelled) { setMembers(result); setError(''); } }).catch(failure => { if (!cancelled) setError((failure as Error).message); });
    return () => { cancelled = true; };
  }, [roomId, api, version]);
  if (error) return <Feedback message={`Não foi possível listar os membros: ${error}`} tone="error" />;
  if (!members) return <p className="muted-copy">Carregando membros…</p>;
  return <ul className="member-list" aria-label="Membros da sala">
    {members.map(member => <li key={member.uid}>
      <span className="member-avatar" aria-hidden="true">{(member.name || member.email || '?').slice(0, 1).toUpperCase()}</span>
      <span className="member-identity"><strong>{member.name || member.email || member.uid}</strong>{member.name && member.email && <small>{member.email}</small>}</span>
      <span className={`role-badge role-${member.role}`}>{roleLabels[member.role] ?? member.role}</span>
    </li>)}
  </ul>;
}

function LogsSection({ roomId, api }: { roomId: string; api: Api }) {
  const today = new Date().toISOString().slice(0, 10);
  const [preset, setPreset] = useState<string>('today');
  const [from, setFrom] = useState(today); const [to, setTo] = useState(today);
  const [logs, setLogs] = useState<AuditRecord[]>([]);
  const [kind, setKind] = useState<AuditKind>('all'); const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false); const [notice, setNotice] = useState(''); const [error, setError] = useState('');
  const [loadedRange, setLoadedRange] = useState('');
  const load = useCallback(async (start: string, end: string) => {
    setLoading(true); setError(''); setNotice('');
    try {
      const result = await api(`/${roomId}/audit?from=${start}&to=${end}`);
      setLogs(result.items ?? []);
      setLoadedRange(start === end ? start.split('-').reverse().join('/') : `${start.split('-').reverse().join('/')} a ${end.split('-').reverse().join('/')}`);
      if (result.truncated) setNotice('Exibindo os 500 registros mais recentes. Reduza o intervalo para ver mais.');
    } catch (failure) { setError((failure as Error).message); }
    finally { setLoading(false); }
  }, [api, roomId]);
  useEffect(() => { void load(today, today); }, [load, today]);
  function choosePreset(id: string, days: number) {
    const start = shiftDay(today, -days);
    setPreset(id); setFrom(start); setTo(today); void load(start, today);
  }
  const visible = useMemo(() => filterAudit(logs, kind, search), [logs, kind, search]);
  const errorCount = logs.filter(log => log.kind === 'error').length;
  function exportCsv() {
    const blob = new Blob([auditCsv(visible)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `forge-logs-${from}_${to}.csv`; link.click();
    URL.revokeObjectURL(url);
  }
  return <>
    <div className="logs-toolbar">
      <div className="segmented-control" role="group" aria-label="Período dos logs">
        {presets.map(item => <button key={item.id} type="button" className={preset === item.id ? 'is-selected' : ''} aria-pressed={preset === item.id} disabled={loading} onClick={() => choosePreset(item.id, item.days)}>{item.label}</button>)}
        <button type="button" className={preset === 'custom' ? 'is-selected' : ''} aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}>Personalizado</button>
      </div>
      <button className="subtle-button" type="button" disabled={loading} onClick={() => void load(from, to)}><Icon name="refresh" size={15} /> {loading ? 'Consultando…' : 'Atualizar'}</button>
    </div>
    {preset === 'custom' && <form className="logs-range" onSubmit={event => { event.preventDefault(); void load(from, to); }}>
      <label className="field">De<input type="date" required max={to} value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label className="field">Até<input type="date" required min={from} value={to} onChange={event => setTo(event.target.value)} /></label>
      <button className="button button-primary" disabled={loading}>Consultar logs</button>
    </form>}
    <div className="logs-filters">
      <label className="field">Tipo de registro<select value={kind} onChange={event => setKind(event.target.value as AuditKind)}><option value="all">Todos</option><option value="action">Ações</option><option value="error">Erros internos</option></select></label>
      <label className="field logs-search">Pesquisar ocorrências<input type="search" placeholder="Pessoa, projeto, ação…" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button className="subtle-button" type="button" disabled={!visible.length} onClick={exportCsv}><Icon name="download" size={15} /> Exportar CSV</button>
    </div>
    <div className="logs-summary" aria-live="polite">
      <span><strong>{logs.length}</strong> {logs.length === 1 ? 'registro' : 'registros'}{loadedRange && ` · ${loadedRange}`}</span>
      <span className={errorCount ? 'has-errors' : ''}><strong>{errorCount}</strong> {errorCount === 1 ? 'erro interno' : 'erros internos'}</span>
      {visible.length !== logs.length && <span><strong>{visible.length}</strong> após filtros</span>}
      <span className="logs-utc">Horários em UTC</span>
    </div>
    <Feedback message={notice} />
    <Feedback message={error} tone="error" />
    {visible.length ? <div className="table-scroll">
      <table className="logs-table">
        <thead><tr><th scope="col">Data/hora</th><th scope="col">Ação</th><th scope="col">Autor</th><th scope="col">Detalhes</th><th scope="col">Origem</th></tr></thead>
        <tbody>{visible.map(log => <tr key={log.id} className={log.kind === 'error' ? 'is-error' : ''}>
          <td className="logs-time"><time dateTime={log.at}>{formatUtc(log.at)}</time></td>
          <td><span className={`log-kind ${log.kind === 'error' ? 'kind-error' : 'kind-action'}`}>{log.kind === 'error' ? 'Erro' : 'Ação'}</span> {actionLabel(log.action)}</td>
          <td title={log.actorEmail ?? log.actorId}>{actorLabel(log)}</td>
          <td className="logs-details">{auditDetails(log) || '—'}</td>
          <td><span className="source-badge">{log.source === 'muse' ? 'Muse' : 'Web'}</span></td>
        </tr>)}</tbody>
      </table>
    </div> : !loading && !error && <p className="logs-empty">Nenhum registro {logs.length ? 'corresponde aos filtros' : 'no período'}.</p>}
  </>;
}

function TokensSection({ roomId, api }: { roomId: string; api: Api }) {
  const [tokens, setTokens] = useState<TokenInfo[] | null>(null);
  const [token, setToken] = useState(''); const [tokenId, setTokenId] = useState('');
  const [message, setMessage] = useState(''); const [tone, setTone] = useState<'info' | 'error'>('info'); const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    if (busy) return; setBusy(true); setMessage('');
    try { await action(); } catch (failure) { setTone('error'); setMessage((failure as Error).message); } finally { setBusy(false); }
  }
  const list = async () => setTokens(await api(`/${roomId}/integration-tokens`));
  async function revoke(id: string) {
    await api(`/${roomId}/integration-tokens/${id}/revoke`, {});
    if (id === tokenId) setToken('');
    setTone('info'); setMessage('Token revogado.');
    if (tokens) await list();
  }
  return <>
    <div className="admin-actions-row">
      <button className="button button-primary" type="button" disabled={busy} onClick={() => void run(async () => { const result = await api(`/${roomId}/integration-tokens`, {}); setToken(result.token); setTokenId(result.tokenId); setTone('info'); setMessage(`Token válido até ${dateFormatter.format(new Date(result.expiresAt))}. Guarde no cofre do Muse.`); if (tokens) await list(); })}>Gerar token do Muse</button>
      <button className="subtle-button" type="button" disabled={busy} onClick={() => void run(list)}>Listar meus tokens</button>
    </div>
    {token && <div className="token-reveal">
      <p>Copie agora. Este segredo não será salvo no navegador.</p>
      <textarea aria-label="Token do Muse" readOnly value={token} onFocus={event => event.currentTarget.select()} />
      <div className="admin-actions-row">
        <button className="subtle-button" type="button" onClick={() => void navigator.clipboard?.writeText(token).then(() => { setTone('info'); setMessage('Token copiado.'); }).catch(() => undefined)}>Copiar</button>
        <button className="subtle-button danger" type="button" disabled={busy} onClick={() => void run(() => revoke(tokenId))}>Revogar token</button>
      </div>
    </div>}
    {tokens && (tokens.length ? <ul className="token-list">{tokens.map(item => <li key={item.tokenId}>
      <code>{item.tokenId.slice(0, 12)}…</code>
      <span>expira em {dateFormatter.format(new Date(item.expiresAt))}</span>
      {item.revoked ? <span className="role-badge">Revogado</span> : Date.parse(item.expiresAt) < Date.now() ? <span className="role-badge">Expirado</span> : <button className="subtle-button danger" type="button" disabled={busy} onClick={() => void run(() => revoke(item.tokenId))}>Revogar acesso</button>}
    </li>)}</ul> : <p className="muted-copy">Nenhum token emitido por você nesta sala.</p>)}
    <Feedback message={message} tone={tone} />
  </>;
}

export function RoomAdminPanel({ roomId, api }: { roomId: string; api: Api }) {
  const [membersVersion, setMembersVersion] = useState(0);
  return <div className="admin-grid">
    <section className="settings-section admin-people" aria-labelledby="admin-people-title">
      <div className="section-heading"><p className="eyebrow">PESSOAS</p><h3 id="admin-people-title">Membros e convites</h3><p className="muted-copy">Convide por e-mail e defina o perfil nesta sala. Reenviar o convite atualiza o perfil.</p></div>
      <InviteSection roomId={roomId} api={api} onInvited={() => setMembersVersion(value => value + 1)} />
      <MembersSection roomId={roomId} api={api} version={membersVersion} />
    </section>
    <section className="settings-section admin-tokens" aria-labelledby="admin-tokens-title">
      <div className="section-heading"><p className="eyebrow">INTEGRAÇÃO</p><h3 id="admin-tokens-title">Tokens do Muse</h3><p className="muted-copy">Tokens valem 30 dias, alcançam só esta sala e respeitam seu perfil atual.</p></div>
      <TokensSection roomId={roomId} api={api} />
    </section>
    <section className="settings-section admin-logs" aria-labelledby="admin-logs-title">
      <div className="section-heading"><p className="eyebrow">AUDITORIA</p><h3 id="admin-logs-title">Logs da sala</h3><p className="muted-copy">Ações e erros internos, mais recentes primeiro. Sem cabeçalhos, conteúdo de requisições ou segredos.</p></div>
      <LogsSection roomId={roomId} api={api} />
    </section>
  </div>;
}
