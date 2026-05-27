import { InvoiceStatus } from '@/types'

const CONFIG: Record<InvoiceStatus, { label: string; bg: string; color: string }> = {
  draft: { label: 'Brouillon', bg: '#f3f4f6', color: '#374151' },
  sent:  { label: 'Envoyée',   bg: '#dbeafe', color: '#1e40af' },
  paid:  { label: 'Payée',     bg: '#dcfce7', color: '#166534' },
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const { label, bg, color } = CONFIG[status] ?? CONFIG.draft
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: bg, color }}
    >
      {label}
    </span>
  )
}
