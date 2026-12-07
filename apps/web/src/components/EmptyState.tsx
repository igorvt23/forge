import { Icon, type IconName } from "./Icon";

interface EmptyStateProps {
  icon: IconName;
  title: string;
  description: string;
  compact?: boolean;
}

export function EmptyState({ icon, title, description, compact = false }: EmptyStateProps) {
  return (
    <div className={"empty-state" + (compact ? " is-compact" : "")}>
      <span className="empty-icon"><Icon name={icon} size={22} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
