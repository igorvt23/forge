import { apiRequest } from "./api/client";
import { useEffect, useState } from "react";
import { PrimaryNavigation } from "./components/PrimaryNavigation";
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
import { DemoRoomProvider, useDemoRoom } from "./demo/DemoRoomContext";
import { AdminPage } from "./pages/AdminPage";
import { RoomToolbarSlot } from "./rooms/RoomToolbar";
import { roleLabels } from "./rooms/audit";
import type { User } from "firebase/auth";

const pageTitles: Record<MainTabId, string> = {
  home: "Home",
  projects: "Projetos",
  kanban: "Kanban",
  settings: "Configurações",
  admin: "Administração",
};

interface WorkspaceProps {
  activeTab: MainTabId;
  onNavigate: (tab: MainTabId) => void;
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
  user: User | null;
  onSignOut: () => void;
  onLeaveDemo: () => void;
}

function Workspace({ activeTab, onNavigate, theme, onThemeChange, user, onSignOut, onLeaveDemo }: WorkspaceProps) {
  const room = useDemoRoom();
  const showAdmin = Boolean(room?.admin);
  const tab = activeTab === "admin" && !showAdmin && room ? "home" : activeTab;
  const identity = user?.email ?? "Demonstração";

  function renderPage() {
    if (tab === "projects") return <ProjectsPage />;
    if (tab === "kanban") return <KanbanPage />;
    if (tab === "settings") return <SettingsPage theme={theme} onThemeChange={onThemeChange} onOpenAdmin={showAdmin ? () => onNavigate("admin") : undefined} />;
    if (tab === "admin") return <AdminPage />;
    return <HomePage />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); onNavigate("home"); }}>
          <img className="brand-logo" src="/favicon.svg" alt="" width={32} height={32} />
          <span>forge</span>
        </a>
        <div className="sidebar-label">ESPAÇO DE TRABALHO</div>
        <PrimaryNavigation activeTab={tab} onNavigate={onNavigate} showAdmin={showAdmin} />
        <div className="sidebar-footer">
          <span className="sidebar-footer-mark">{identity.slice(0, 1).toUpperCase()}</span>
          <div><strong title={identity}>{identity}</strong><small>{room ? `${room.room.name}${room.role ? " · " + (roleLabels[room.role] ?? room.role) : ""}` : user ? "Nenhuma sala selecionada" : "Dados apenas nesta aba"}</small></div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><img className="brand-logo" src="/favicon.svg" alt="" width={28} height={28} /><strong>forge</strong></div>
          <div className="breadcrumb"><span>{room?.room.name ?? "Forge"}</span><span className="breadcrumb-separator">/</span><strong>{pageTitles[tab]}</strong></div>
          <div className="account-controls">
            {user ? (
              <><span className="account-email">{user.email}</span><button className="text-button" onClick={onSignOut} type="button">Sair</button></>
            ) : (
              <><span className="demo-status">Demonstração temporária</span><button className="text-button" onClick={onLeaveDemo} type="button">Encerrar</button></>
            )}
          </div>
        </header>
        <main className="main-content" id="main-content">
          <div className="page-heading-row">
            <div><p className="eyebrow">FORGE <span className="heading-divider">/</span> {room ? room.room.name.toUpperCase() : "SEM SALA"}</p><h1>{pageTitles[tab]}</h1></div>
            {user ? (room?.role && <span className={`build-badge role-${room.role}`}>{roleLabels[room.role] ?? room.role}</span>) : <span className="build-badge">DEMO</span>}
          </div>
          <RoomToolbarSlot />
          {renderPage()}
        </main>
      </div>

      <PrimaryNavigation activeTab={tab} onNavigate={onNavigate} showAdmin={showAdmin} mobile />
    </div>
  );
}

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

  const appContent = <Workspace activeTab={activeTab} onNavigate={setActiveTab} theme={theme} onThemeChange={setTheme} user={user} onSignOut={() => void signOut()} onLeaveDemo={leaveDemo} />;

  return demoMode && !user ? <DemoRoomProvider>{appContent}</DemoRoomProvider> : <CloudRoomProvider>{appContent}</CloudRoomProvider>;
}
