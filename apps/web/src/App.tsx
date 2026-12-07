import { apiRequest } from "./api/client";
import { useEffect, useState } from "react";
import { PrimaryNavigation } from "./components/PrimaryNavigation";
import { Icon } from "./components/Icon";
import { HomePage } from "./pages/HomePage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { KanbanPage } from "./pages/KanbanPage";
import { SettingsPage } from "./pages/SettingsPage";
import type { AppTheme, MainTabId } from "./types";
import { useAuth } from "./auth/AuthContext";
import { firebaseConfigured } from "./firebase";
import { SignInPage } from "./components/SignInPage";
import { CloudRoomProvider } from "./rooms/CloudRoomProvider";
import { PasswordSetupPage } from './components/PasswordSetupPage';
import { DemoRoomProvider } from "./demo/DemoRoomContext";

const pageTitles: Record<MainTabId, string> = {
  home: "Home",
  projects: "Projetos",
  kanban: "Kanban",
  settings: "Configurações",
};

const demoModeKey = "forge-demo-mode";

function readDemoMode() {
  try {
    return window.sessionStorage.getItem(demoModeKey) === "active";
  } catch {
    return false;
  }
}

export function App() {
  const { status, user, signIn, signOut, resetPassword } = useAuth();
  const [activeTab, setActiveTab] = useState<MainTabId>("home");
  const [theme, setTheme] = useState<AppTheme>("dark");
  const [demoMode, setDemoMode] = useState(readDemoMode);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void apiRequest(user, '/auth/preferences').then(data => { if (!cancelled && ['dark', 'light'].includes(data.theme)) setTheme(data.theme); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [user]);

  function enterDemo() {
    try {
      window.sessionStorage.setItem(demoModeKey, "active");
    } catch {
      // The demo can still open without persisting data when browser storage is unavailable.
    }
    setDemoMode(true);
  }

  function leaveDemo() {
    try {
      window.sessionStorage.removeItem(demoModeKey);
      window.sessionStorage.removeItem("forge-demo-state");
    } catch {
      // No persistent data remains when browser storage is unavailable.
    }
    setDemoMode(false);
  }

  const actionParams = new URLSearchParams(window.location.search);
  if (actionParams.get('mode') === 'resetPassword' && actionParams.get('oobCode')) return <PasswordSetupPage code={actionParams.get('oobCode')!} />;

  if (status === "checking") {
    return <main className="auth-screen"><p className="muted-copy">Carregando sessão…</p></main>;
  }

  if (!user && !demoMode) {
    return (
      <SignInPage
        configured={firebaseConfigured}
        onOpenDemo={enterDemo}
        onResetPassword={resetPassword}
        onSignIn={signIn}
      />
    );
  }

  function renderPage() {
    if (activeTab === "projects") return <ProjectsPage />;
    if (activeTab === "kanban") return <KanbanPage />;
    if (activeTab === "settings") return <SettingsPage theme={theme} onThemeChange={setTheme} />;
    return <HomePage />;
  }

  const appContent = (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setActiveTab("home"); }}>
          <span className="brand-mark"><Icon name="spark" size={20} /></span>
          <span>forge</span>
        </a>
        <div className="sidebar-label">ESPAÇO DE TRABALHO</div>
        <PrimaryNavigation activeTab={activeTab} onNavigate={setActiveTab} />
        <div className="sidebar-footer">
          <span className="sidebar-footer-mark">F</span>
          <div><strong>Forge</strong><small>Central de projetos</small></div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><Icon name="spark" size={18} /></span><strong>forge</strong></div>
          <div className="breadcrumb"><span>Forge</span><span className="breadcrumb-separator">/</span><strong>{pageTitles[activeTab]}</strong></div>
          <div className="account-controls">
            {user ? (
              <><span className="account-email">{user.email}</span><button className="text-button" onClick={() => void signOut()} type="button">Sair</button></>
            ) : (
              <><span className="demo-status">Demonstração temporária</span><button className="text-button" onClick={leaveDemo} type="button">Encerrar</button></>
            )}
          </div>
        </header>
        <main className="main-content" id="main-content">
          <div className="page-heading-row">
            <div><p className="eyebrow">FORGE <span className="heading-divider">/</span> NEXUS READY</p><h1>{pageTitles[activeTab]}</h1></div>
            <span className="build-badge">INÍCIO DO PROJETO</span>
          </div>
          {renderPage()}
        </main>
      </div>

      <PrimaryNavigation activeTab={activeTab} onNavigate={setActiveTab} mobile />
    </div>
  );

  return demoMode && !user ? <DemoRoomProvider>{appContent}</DemoRoomProvider> : <CloudRoomProvider>{appContent}</CloudRoomProvider>;
}
