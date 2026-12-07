import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DemoRoomProvider, useDemoRoom } from '../demo/DemoRoomContext';
import { TimerControls } from './TimerControls';
import { KanbanPage } from '../pages/KanbanPage';
afterEach(() => { cleanup(); sessionStorage.clear(); });
function TimerTest() { const context = useDemoRoom()!; return <><TimerControls project={context.room.projects[0]} /><button onClick={() => context.pauseProject('p', 'Foco')}>Pausar projeto de teste</button></>; }
function seed(open = false) {
  sessionStorage.setItem('forge-demo-state', JSON.stringify({ id: 'r', name: 'Sala', projects: [{ id: 'p', name: 'Projeto', description: '', columnId: 'in-progress', executionState: 'active', pauseReason: null, activities: [], createdAt: new Date().toISOString(), completedAt: null, ...(open ? { openTimers: { demo: new Date(Date.now() - 5000).toISOString() } } : {}) }] }));
}
it('cronômetro inicia explicitamente e a pausa encerra a sessão', async () => {
  seed(); render(<DemoRoomProvider><TimerTest /></DemoRoomProvider>);
  expect(screen.queryByRole('timer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar meu cronômetro' }));
  expect(await screen.findByRole('timer')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pausar projeto de teste' }));
  await waitFor(() => expect(screen.queryByRole('timer')).toBeNull());
  expect(JSON.parse(sessionStorage.getItem('forge-demo-state')!).projects[0].workedMilliseconds).toBeGreaterThanOrEqual(0);
});
it('sessão recuperada pede revisão e soma o período apenas ao encerrar', async () => {
  seed(true); render(<DemoRoomProvider><TimerTest /></DemoRoomProvider>);
  expect(screen.getByText(/Há uma sessão em aberto desde/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Encerrar cronômetro agora' }));
  await waitFor(() => expect(screen.queryByRole('timer')).toBeNull());
  expect(JSON.parse(sessionStorage.getItem('forge-demo-state')!).projects[0].workedByUser.demo).toBeGreaterThanOrEqual(5000);
});
it('cria e renomeia coluna e preserva nomes na seleção dos cartões', async () => {
  seed(); render(<DemoRoomProvider><KanbanPage /></DemoRoomProvider>);
  fireEvent.click(screen.getByText('Configurar colunas do Kanban'));
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar coluna' }));
  fireEvent.change(screen.getByLabelText('Nome da coluna 6'), { target: { value: 'Entrega interna' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar colunas' }));
  expect(await screen.findByRole('heading', { name: 'Entrega interna' })).toBeTruthy();
  expect(screen.getAllByRole('option', { name: 'Entrega interna' }).length).toBeGreaterThan(0);
});
