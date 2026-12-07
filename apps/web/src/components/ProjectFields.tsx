export interface ProjectFieldsValue { name: string; description: string; color: string; plannedDate: string; priority: number }
export function ProjectFields({ value, onChange, disabled = false, prefix = 'project' }: { value: ProjectFieldsValue; onChange: (value: ProjectFieldsValue) => void; disabled?: boolean; prefix?: string }) {
  return <>
    <label htmlFor={`${prefix}-name`}>Nome do projeto</label><input id={`${prefix}-name`} required maxLength={200} disabled={disabled} value={value.name} onChange={event => onChange({ ...value, name: event.target.value })} />
    <label htmlFor={`${prefix}-description`}>Descrição <span>(opcional)</span></label><textarea id={`${prefix}-description`} maxLength={4000} rows={2} disabled={disabled} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} />
    <label htmlFor={`${prefix}-color`}>Cor do projeto</label><input id={`${prefix}-color`} type="color" disabled={disabled} value={value.color} onChange={event => onChange({ ...value, color: event.target.value })} />
    <label htmlFor={`${prefix}-date`}>Data de planejamento</label><input id={`${prefix}-date`} type="date" disabled={disabled} value={value.plannedDate} onChange={event => onChange({ ...value, plannedDate: event.target.value })} />
    <small>Planejar uma data não inicia a execução nem registra horas trabalhadas.</small>
    <label htmlFor={`${prefix}-priority`}>Prioridade de produção (menor primeiro)</label><input id={`${prefix}-priority`} required type="number" min={1} step={1} disabled={disabled} value={value.priority} onChange={event => onChange({ ...value, priority: Number(event.target.value) })} />
  </>;
}
