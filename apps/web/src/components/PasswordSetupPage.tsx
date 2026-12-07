import { useEffect, useState, type FormEvent } from 'react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { firebaseAuth } from '../firebase';

export function PasswordSetupPage({ code }: { code: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('Verificando convite…');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!firebaseAuth) { setMessage('O administrador precisa configurar o Firebase antes de ativar contas.'); return; }
    let cancelled = false;
    void verifyPasswordResetCode(firebaseAuth, code).then(address => {
      if (!cancelled) { setEmail(address); setMessage('Defina a senha da sua conta.'); }
    }).catch(() => { if (!cancelled) setMessage('Link inválido ou expirado. Solicite um novo convite.'); });
    return () => { cancelled = true; };
  }, [code]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!firebaseAuth || busy) return;
    if (password.length < 12) { setMessage('Use pelo menos 12 caracteres.'); return; }
    if (password !== confirmation) { setMessage('As senhas precisam ser iguais.'); return; }
    setBusy(true);
    try { await confirmPasswordReset(firebaseAuth, code, password); setDone(true); setMessage('Senha cadastrada. Entre com seu e-mail e a nova senha.'); }
    catch { setMessage('Não foi possível cadastrar a senha. O link pode ter expirado ou a senha não atende à política da conta.'); }
    finally { setBusy(false); }
  }
  return <main className="auth-screen"><section className="auth-panel"><h1>Cadastrar senha</h1><p role="status">{message}</p>{email && !done && <form className="auth-form" onSubmit={submit}><p>{email}</p><label>Senha<input type="password" autoComplete="new-password" required minLength={12} value={password} onChange={event => setPassword(event.target.value)} /></label><label>Confirmar senha<input type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label><button className="button button-primary" disabled={busy}>{busy ? 'Salvando…' : 'Cadastrar senha'}</button></form>}{done && <a href="/">Entrar no Forge</a>}</section></main>;
}
