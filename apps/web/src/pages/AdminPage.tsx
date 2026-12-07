import { EmptyState } from '../components/EmptyState';
import { useDemoRoom } from '../demo/DemoRoomContext';
import { RoomAdminPanel } from '../rooms/RoomAdminPanel';

export function AdminPage() {
  const context = useDemoRoom();
  const admin = context?.admin;
  return <div className="page-stack">
    <section className="page-intro">
      <p className="eyebrow">ADMINISTRAÇÃO {context ? `· ${context.room.name}` : ''}</p>
      <h2>Pessoas, integrações e logs.</h2>
      <p className="muted-copy">Tudo o que acontece na sala fica registrado na auditoria, sem dados sensíveis.</p>
    </section>
    {admin
      ? <RoomAdminPanel key={admin.roomId} roomId={admin.roomId} api={admin.api} />
      : <section className="panel project-empty-panel"><EmptyState icon="shield" title="Acesso restrito" description="Somente admin/dev de uma sala real acessa convites, tokens e logs." /></section>}
  </div>;
}
