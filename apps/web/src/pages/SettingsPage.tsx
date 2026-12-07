import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useDemoRoom } from "../demo/DemoRoomContext";
import { apiRequest } from "../api/client";
import type { AppTheme } from "../types";
import { Icon } from "../components/Icon";

interface SettingsPageProps {
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
  onOpenAdmin?: () => void;
}

export function SettingsPage({ theme, onThemeChange, onOpenAdmin }: SettingsPageProps) {
  const { user, resetPassword } = useAuth();
  const room = useDemoRoom();
  const [name, setName] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) void apiRequest(user, '/auth/preferences').then(data => setName(data.name)).catch(() => setMessage('Não foi possível carregar o perfil.')); }, [user]);
  return (
    <div className="page-stack">
      <section className="page-intro">
        <p className="eyebrow">PREFERÊNCIAS</p>
        <h2>Configure o Forge.</h2>
        <p className="muted-copy">Aparência, perfil e acesso à administração da sala.</p>
      </section>

      <section className="settings-section" aria-labelledby="appearance-title">
        <div className="settings-section-heading">
          <div><p className="eyebrow">APARÊNCIA</p><h3 id="appearance-title">Tema</h3></div>
          <span className="settings-hint">Dark é o padrão inicial</span>
        </div>
        <div className="theme-options" role="group" aria-label="Tema da interface">
          <button aria-pressed={theme === "dark"} className={"theme-option theme-option-dark" + (theme === "dark" ? " is-selected" : "")} onClick={() => onThemeChange("dark")} type="button">
            <span className="theme-preview theme-preview-dark"><span /><span /><span /></span>
            <span className="theme-option-label"><Icon name="moon" size={17} /> Escuro</span>
          </button>
          <button aria-pressed={theme === "light"} className={"theme-option theme-option-light" + (theme === "light" ? " is-selected" : "")} onClick={() => onThemeChange("light")} type="button">
            <span className="theme-preview theme-preview-light"><span /><span /><span /></span>
            <span className="theme-option-label"><Icon name="sun" size={17} /> Claro</span>
          </button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="profile-title">
        <div><p className="eyebrow">PERFIL</p><h3 id="profile-title">Dados pessoais</h3></div>
        {user ? <form className="project-create-form" onSubmit={async event => { event.preventDefault(); if (busy) return; setBusy(true); try { await apiRequest(user, '/auth/preferences', { name, theme }); setMessage('Perfil e tema salvos na nuvem.'); } catch { setMessage('Não foi possível salvar o perfil.'); } finally { setBusy(false); } }}><label className="field">Seu nome<input required maxLength={120} value={name} disabled={busy} onChange={event => setName(event.target.value)} /></label><p className="muted-copy">E-mail da conta: <strong>{user.email}</strong></p><div className="form-actions"><button type="button" className="subtle-button" disabled={busy} onClick={async () => { setBusy(true); try { await resetPassword(user.email ?? ''); setMessage('Solicitação de redefinição de senha enviada. Confira seu e-mail.'); } catch { setMessage('Não foi possível solicitar a redefinição.'); } finally { setBusy(false); } }}>Alterar minha senha por e-mail</button><button className="button button-primary" disabled={busy}>Salvar perfil e tema</button></div></form> : <p className="muted-copy">A demonstração é temporária. Perfil e senha ficam disponíveis nas contas reais.</p>}
        {message && <p className="inline-feedback is-info" role="status">{message}</p>}
      </section>
      <section className="settings-section" aria-labelledby="admin-title">
        <div className="settings-section-heading">
          <div><p className="eyebrow">ADMINISTRAÇÃO</p><h3 id="admin-title">Logs e auditoria</h3></div>
          {onOpenAdmin && <button className="button button-primary" type="button" onClick={onOpenAdmin}>Abrir administração</button>}
        </div>
        <p className="muted-copy">{room?.admin ? 'Convites, membros, tokens do Muse e logs da sala ficam na aba Administração.' : room?.role === 'admin' || !user ? 'Logs e administração estão disponíveis apenas em salas reais na nuvem.' : 'Somente admin/dev acessa os logs e a administração de contas.'}</p>
      </section>
    </div>
  );
}
