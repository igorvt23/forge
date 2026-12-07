import type { MainTabId } from "../types";
import { Icon, type IconName } from "./Icon";

const tabs: Array<{ id: MainTabId; label: string; icon: IconName }> = [
  { id: "home", label: "Home", icon: "home" },
  { id: "projects", label: "Projetos", icon: "projects" },
  { id: "kanban", label: "Kanban", icon: "kanban" },
  { id: "settings", label: "Configurações", icon: "settings" },
];
const adminTab: { id: MainTabId; label: string; icon: IconName } = { id: "admin", label: "Administração", icon: "shield" };

interface PrimaryNavigationProps {
  activeTab: MainTabId;
  onNavigate: (tab: MainTabId) => void;
  mobile?: boolean;
  showAdmin?: boolean;
}

export function PrimaryNavigation({ activeTab, onNavigate, mobile = false, showAdmin = false }: PrimaryNavigationProps) {
  return (
    <nav aria-label={mobile ? "Navegação móvel" : "Navegação principal"} className={(mobile ? "mobile-nav" : "primary-nav") + (showAdmin ? " has-admin" : "")}>
      {(showAdmin ? [...tabs, adminTab] : tabs).map((tab) => (
        <button aria-current={activeTab === tab.id ? "page" : undefined} className={"nav-item" + (activeTab === tab.id ? " is-active" : "")} key={tab.id} onClick={() => onNavigate(tab.id)} type="button">
          <Icon name={tab.icon} size={19} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
