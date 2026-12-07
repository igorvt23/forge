import { formatDuration } from "../projects/order";
import { useMemo, useState } from "react";
import type { CalendarView } from "../types";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { useDemoRoom } from '../demo/DemoRoomContext';
import { ProjectCreate } from '../components/ProjectCreate';
import { ProjectDetailsDialog } from '../components/ProjectDetailsDialog';
import { dateKey, projectDayKinds } from '../projects/calendar';

const weekdayLabels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const longDateFormatter = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  return start;
}

function getVisibleDates(referenceDate: Date, view: CalendarView) {
  if (view === "day") return [new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())];

  if (view === "week") {
    const monday = startOfWeek(referenceDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }

  const firstDay = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
  const gridStart = startOfWeek(firstDay);
  const dayCount = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
  const offset = (firstDay.getDay() + 6) % 7;
  const gridSize = Math.ceil((offset + dayCount) / 7) * 7;

  return Array.from({ length: gridSize }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
}

function shiftPeriod(date: Date, view: CalendarView, direction: -1 | 1) {
  const shifted = new Date(date);
  if (view === "month") {
    shifted.setDate(1);
    shifted.setMonth(shifted.getMonth() + direction);
  }
  if (view === "week") shifted.setDate(shifted.getDate() + direction * 7);
  if (view === "day") shifted.setDate(shifted.getDate() + direction);
  return shifted;
}

export function HomePage() {
  const context = useDemoRoom();
  const projects = context?.room.projects ?? [];
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [existingId, setExistingId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [message, setMessage] = useState('');
  const selectedProject = projects.find(project => project.id === selectedProjectId);
  const existingProject = projects.find(project => project.id === existingId);
  async function linkProject() {
    if (!context || !selectedDay || !existingId || linking) return;
    setLinking(true); setMessage('');
    try {
      const updated = await context.updateProject(existingId, { plannedDate: selectedDay });
      setMessage(updated ? 'Projeto vinculado à data, sem iniciar execução.' : 'Não foi possível vincular. Confira a mensagem da sala.');
    } catch { setMessage('Não foi possível vincular o projeto. Tente novamente.'); }
    finally { setLinking(false); }
  }
  const [view, setView] = useState<CalendarView>("month");
  const [referenceDate, setReferenceDate] = useState(() => new Date());
  const visibleDates = useMemo(() => getVisibleDates(referenceDate, view), [referenceDate, view]);
  const periodLabel = view === "day" ? longDateFormatter.format(referenceDate) : monthFormatter.format(referenceDate);
  const viewLabels: Record<CalendarView, string> = { month: "Mês", week: "Semana", day: "Dia" };

  return (
    <div className="page-stack">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">VISÃO GERAL</p>
          <h2>Seu tempo, seus projetos.</h2>
          <p className="muted-copy">Acompanhe períodos de execução e pausa em um só lugar.</p>
        </div>
        <div className="today-chip"><span className="status-dot" />{longDateFormatter.format(new Date())}</div>
      </section>

      <section aria-labelledby="calendar-title" className="panel calendar-panel">
        <div className="panel-heading calendar-heading">
          <div><p className="eyebrow">LINHA DO TEMPO</p><h2 id="calendar-title">Calendário</h2></div>
          <div aria-label="Visualização do calendário" className="segmented-control" role="group">
            {(["month", "week", "day"] as const).map((option) => (
              <button aria-pressed={view === option} className={view === option ? "is-selected" : ""} key={option} onClick={() => setView(option)} type="button">
                {viewLabels[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="calendar-toolbar">
          <div className="period-controls">
            <button aria-label="Período anterior" className="icon-button" onClick={() => setReferenceDate((date) => shiftPeriod(date, view, -1))} type="button"><Icon name="chevron-left" /></button>
            <button aria-label="Próximo período" className="icon-button" onClick={() => setReferenceDate((date) => shiftPeriod(date, view, 1))} type="button"><Icon name="chevron-right" /></button>
            <span className="period-label">{periodLabel}</span>
          </div>
          <button className="subtle-button" onClick={() => setReferenceDate(new Date())} type="button">Hoje</button>
        </div>

        <div className={"calendar-grid view-" + view}>
          {view !== "day" && weekdayLabels.map((weekday) => <div className="weekday-label" key={weekday}>{weekday}</div>)}
          {visibleDates.map((date) => {
            const isToday = date.toDateString() === new Date().toDateString();
            const isCurrentMonth = date.getMonth() === referenceDate.getMonth();
            const dayClass = "calendar-day" + (isToday ? " is-today" : "") + (!isCurrentMonth && view === "month" ? " is-outside" : "");
            return (
              <div className={dayClass} key={date.getTime()}>
                <button className="calendar-date-button" aria-label={`Projetos em ${dateKey(date)}`} onClick={() => { setSelectedDay(dateKey(date)); setExistingId(''); setMessage(''); }} type="button"><span className="day-number">{date.getDate()}</span></button>
                {view === "day" && <span className="day-name">{new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(date)}</span>}
                {projects.map(project => {
                  const kinds = projectDayKinds(project, date);
                  return kinds.length > 0 && <button aria-label={`Abrir ${project.name}: ${kinds.join(", ")}`} key={project.id} type="button" className={`calendar-project${kinds.includes('Pausa') ? ' has-pause' : ''}`} style={{ borderLeftColor: project.color ?? '#F5A623' }} onClick={() => setSelectedProjectId(project.id)} title={`${project.name} · ${kinds.join(' · ')}`}><strong>{project.name}</strong><small>{kinds.join(' · ')}</small></button>;
                })}
              </div>
            );
          })}
        </div>
        {!projects.some(project => visibleDates.some(date => projectDayKinds(project, date).length)) && <div className="calendar-empty"><EmptyState compact description="Clique em um dia para planejar projetos. Novas execuções e pausas aparecerão na linha do tempo." icon="calendar" title="Nenhum projeto neste período" /></div>}
      </section>

      {selectedDay && <section className="panel calendar-day-actions" aria-label={`Planejamento em ${selectedDay}`}>
        <div className="project-state-heading"><h2>{selectedDay.split('-').reverse().join('/')}</h2><button type="button" className="text-button" onClick={() => setSelectedDay(null)}>Fechar planejamento</button></div>
        {context ? <>
          <ProjectCreate key={`${context.room.id}-${selectedDay}`} label="Criar projeto nesta data" initialPlannedDate={selectedDay} onCreated={setSelectedProjectId} />
          <label htmlFor="calendar-existing">Selecionar projeto existente</label><select id="calendar-existing" value={existingId} disabled={linking} onChange={event => { setExistingId(event.target.value); setMessage(''); }}><option value="">Selecione um projeto</option>{projects.map(project => <option value={project.id} key={project.id}>{project.name}{project.completedAt ? ' · concluído' : ''}</option>)}</select>
          <div className="form-actions"><button className="button button-secondary" disabled={!existingId} onClick={() => setSelectedProjectId(existingId)} type="button">Abrir projeto</button>{context.role !== 'worker' && <button className="button button-primary" type="button" disabled={!existingId || Boolean(existingProject?.completedAt || existingProject?.archivedAt) || linking} onClick={() => void linkProject()}>{linking ? 'Vinculando…' : 'Vincular à data'}</button>}</div>
          {existingProject?.completedAt && <small>O ciclo concluído pode ser consultado, mas não pode ser alterado.</small>}
          {existingProject?.plannedDate && <small>Data atual: {existingProject.plannedDate.split('-').reverse().join('/')}. Vincular substitui a data de planejamento.</small>}
        </> : <p>Crie ou selecione uma sala para planejar seus projetos.</p>}
        {message && <p role="status">{message}</p>}
      </section>}

      {selectedProject && <ProjectDetailsDialog key={selectedProject.id} project={selectedProject} onClose={() => setSelectedProjectId(null)} />}

      <section className="summary-strip" aria-label="Resumo">
        <div className="summary-card"><span className="summary-label">Em execução</span><strong>{projects.filter(project => !project.archivedAt && project.executionState === 'active').length}</strong><span className="summary-footnote">projetos ativos</span></div>
        <div className="summary-card"><span className="summary-label">Pausados</span><strong>{projects.filter(project => !project.archivedAt && project.executionState === 'paused').length}</strong><span className="summary-footnote">aguardando retomada</span></div>
        <div className="summary-card summary-card-accent"><span className="summary-label">Tempo trabalhado</span><strong>{formatDuration(projects.reduce((total, project) => total + (project.workedByUser?.[context?.userId ?? "demo"] ?? 0), 0))}</strong><span className="summary-footnote">seu tempo confirmado na sala</span></div>
      </section>
    </div>
  );
}
