import { AgencyStatus } from '@/types'

const CONFIG: Record<AgencyStatus, { label: string; bg: string; color: string }> = {
  trial:     { label: 'Essai',    bg: '#fef3c7', color: '#92400e' },
  active:    { label: 'Actif',    bg: '#dcfce7', color: '#166534' },
  suspended: { label: 'Suspendu', bg: '#fee2e2', color: '#991b1b' },
  expired:   { label: 'Expiré',   bg: '#f3f4f6', color: '#374151' },
}

export function AgencyStatusBadge({ status }: { status: AgencyStatus }) {
  const { label, bg, color } = CONFIG[status] ?? CONFIG.trial
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: bg, color }}
    >
      {label}
    </span>
  )
}
