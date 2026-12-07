import type { AppTheme } from "../types";
import { Icon } from "../components/Icon";

interface SettingsPageProps {
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
}

export function SettingsPage({ theme, onThemeChange }: SettingsPageProps) {
  return (
    <div className="page-stack">
      <section className="page-intro">
        <p className="eyebrow">PREFERÊNCIAS</p>
        <h2>Configure o Forge.</h2>
        <p className="muted-copy">A identidade visual começa em Amber &amp; Graphite.</p>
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

      <section className="settings-section settings-placeholder" aria-labelledby="profile-title">
        <div><p className="eyebrow">PERFIL</p><h3 id="profile-title">Dados pessoais</h3><p className="muted-copy">Perfil e senha entram junto com a autenticação.</p></div>
        <span className="coming-soon">Etapa futura</span>
      </section>

      <section className="settings-section settings-placeholder" aria-labelledby="admin-title">
        <div><p className="eyebrow">ADMINISTRAÇÃO</p><h3 id="admin-title">Logs e auditoria</h3><p className="muted-copy">A visualização será protegida pela API administrativa.</p></div>
        <span className="coming-soon">Etapa futura</span>
      </section>
    </div>
  );
}
