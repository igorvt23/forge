export interface ProjectFieldsValue { name: string; description: string; color: string; plannedDate: string; priority: number }
export function ProjectFields({ value, onChange, disabled = false, prefix = 'project' }: { value: ProjectFieldsValue; onChange: (value: ProjectFieldsValue) => void; disabled?: boolean; prefix?: string }) {
  return <div className="project-fields">
    <div className="field field-wide"><label htmlFor={`${prefix}-name`}>Nome do projeto</label><input id={`${prefix}-name`} autoFocus={prefix === "new-project"} required maxLength={200} disabled={disabled} value={value.name} placeholder="Ex.: Site institucional" onChange={event => onChange({ ...value, name: event.target.value })} /></div>
    <div className="field field-wide"><label htmlFor={`${prefix}-description`}>Descrição <span>(opcional)</span></label><textarea id={`${prefix}-description`} maxLength={4000} rows={2} disabled={disabled} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} /></div>
    <div className="field"><label htmlFor={`${prefix}-color`}>Cor do projeto</label><input className="color-input" id={`${prefix}-color`} type="color" disabled={disabled} value={value.color} onChange={event => onChange({ ...value, color: event.target.value })} /></div>
    <div className="field"><label htmlFor={`${prefix}-date`}>Data de planejamento</label><input id={`${prefix}-date`} type="date" disabled={disabled} value={value.plannedDate} onChange={event => onChange({ ...value, plannedDate: event.target.value })} /></div>
    <div className="field"><label htmlFor={`${prefix}-priority`}>Prioridade (menor primeiro)</label><input id={`${prefix}-priority`} required type="number" min={1} step={1} disabled={disabled} value={value.priority} onChange={event => onChange({ ...value, priority: Number(event.target.value) })} /></div>
    <small className="field-hint field-wide">Planejar uma data não inicia a execução nem registra horas trabalhadas.</small>
  </div>;
}
