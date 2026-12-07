import { useMemo, useState } from "react";
import type { CalendarView } from "../types";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";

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
                <span className="day-number">{date.getDate()}</span>
                {view === "day" && <span className="day-name">{new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(date)}</span>}
              </div>
            );
          })}
        </div>
        <div className="calendar-empty">
          <EmptyState compact description="Os períodos dos projetos aparecerão aqui quando forem cadastrados." icon="calendar" title="Nenhum projeto neste período" />
        </div>
      </section>

      <section className="summary-strip" aria-label="Resumo">
        <div className="summary-card"><span className="summary-label">Em execução</span><strong>0</strong><span className="summary-footnote">projetos ativos</span></div>
        <div className="summary-card"><span className="summary-label">Pausados</span><strong>0</strong><span className="summary-footnote">aguardando retomada</span></div>
        <div className="summary-card summary-card-accent"><span className="summary-label">Tempo trabalhado</span><strong>—</strong><span className="summary-footnote">sessões ainda não habilitadas</span></div>
      </section>
    </div>
  );
}
