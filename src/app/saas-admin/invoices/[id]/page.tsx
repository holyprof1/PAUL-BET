'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { db } from '@/lib/firebase/client'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Invoice } from '@/types'
import { InvoiceStatusBadge } from '@/components/saas/InvoiceStatusBadge'
import { InvoicePDF } from '@/components/saas/InvoicePDF'
import { PDFDownloadLink, PDFViewer } from '@react-pdf/renderer'
import { toast } from 'sonner'
import { ArrowLeft, Download, Edit2, Check } from 'lucide-react'
import Link from 'next/link'

const STATUS_OPTIONS: Array<{ value: Invoice['status']; label: string }> = [
  { value: 'draft', label: 'Brouillon' },
  { value: 'sent',  label: 'Envoyée' },
  { value: 'paid',  label: 'Payée' },
]

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [invoice,    setInvoice]    = useState<Invoice | null>(null)
  const [loading,    setLoading]    = useState(true)
  const [editStatus, setEditStatus] = useState(false)
  const [newStatus,  setNewStatus]  = useState<Invoice['status']>('draft')

  useEffect(() => {
    getDoc(doc(db, COLLECTIONS.INVOICES, id)).then(snap => {
      if (snap.exists()) {
        const inv = convertDoc<Invoice>(snap.id, snap.data())
        setInvoice(inv)
        setNewStatus(inv.status)
      }
      setLoading(false)
    })
  }, [id])

  async function saveStatus() {
    if (!invoice) return
    const patch: Partial<Invoice> = { status: newStatus }
    if (newStatus === 'paid' && !invoice.paid_date) patch.paid_date = new Date().toISOString().split('T')[0]
    await updateDoc(doc(db, COLLECTIONS.INVOICES, id), patch)
    setInvoice(i => i ? { ...i, ...patch } : i)
    setEditStatus(false)
    toast.success('Statut mis à jour')
  }

  function fmt(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' FCFA'
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Chargement…</p>
    </div>
  )
  if (!invoice) return null

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/saas-admin/invoices"
            className="p-2 rounded-lg"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold font-mono" style={{ color: 'var(--accent)' }}>
              {invoice.invoice_number}
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{invoice.agency_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Statut */}
          {editStatus ? (
            <div className="flex items-center gap-2">
              <select
                value={newStatus}
                onChange={e => setNewStatus(e.target.value as Invoice['status'])}
                className="px-3 py-2 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <button onClick={saveStatus}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white"
                style={{ background: 'var(--accent)' }}>
                <Check className="h-3.5 w-3.5" /> OK
              </button>
              <button onClick={() => setEditStatus(false)}
                className="px-3 py-2 rounded-lg text-sm"
                style={{ color: 'var(--text-muted)' }}>
                Annuler
              </button>
            </div>
          ) : (
            <button onClick={() => setEditStatus(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border"
              style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
              <Edit2 className="h-3.5 w-3.5" />
              <InvoiceStatusBadge status={invoice.status} />
            </button>
          )}
          {/* Téléchargement PDF */}
          <PDFDownloadLink
            document={<InvoicePDF invoice={invoice} />}
            fileName={`${invoice.invoice_number}.pdf`}
          >
            {({ loading: pdfLoading }) => (
              <button
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
                style={{ background: 'var(--accent)' }}
              >
                <Download className="h-4 w-4" />
                {pdfLoading ? 'Génération…' : 'Télécharger PDF'}
              </button>
            )}
          </PDFDownloadLink>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-5">
        {/* Aperçu PDF */}
        <div className="col-span-2 rounded-xl overflow-hidden"
          style={{ border: '1px solid var(--border-subtle)', height: 700 }}>
          <PDFViewer width="100%" height="100%" showToolbar={false}>
            <InvoicePDF invoice={invoice} />
          </PDFViewer>
        </div>

        {/* Détails */}
        <div className="space-y-4">
          <div className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Récapitulatif</h3>
            <div className="space-y-2">
              {[
                { l: 'Agence',      v: invoice.agency_name },
                { l: 'Émission',    v: new Date(invoice.issue_date).toLocaleDateString('fr-FR') },
                { l: 'Échéance',    v: new Date(invoice.due_date).toLocaleDateString('fr-FR') },
                ...(invoice.paid_date ? [{ l: 'Payée le', v: new Date(invoice.paid_date).toLocaleDateString('fr-FR') }] : []),
              ].map(({ l, v }) => (
                <div key={l} className="flex justify-between text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>{l}</span>
                  <span style={{ color: 'var(--text-primary)' }}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl p-4 space-y-2"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Montants</h3>
            {[
              { l: 'Sous-total HT', v: fmt(invoice.subtotal_ht) },
              { l: `TVA ${invoice.tva_rate}%`, v: fmt(invoice.tva_amount) },
            ].map(({ l, v }) => (
              <div key={l} className="flex justify-between text-xs">
                <span style={{ color: 'var(--text-muted)' }}>{l}</span>
                <span style={{ color: 'var(--text-primary)' }}>{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-center pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Total TTC</span>
              <span className="text-base font-bold" style={{ color: 'var(--accent)' }}>{fmt(invoice.total_ttc)}</span>
            </div>
          </div>

          {/* Lignes */}
          <div className="rounded-xl p-4 space-y-2"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Lignes</h3>
            {invoice.items.map((item, i) => (
              <div key={i} className="space-y-0.5">
                <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>{item.description}</p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {item.quantity} × {fmt(item.unit_price_ht)} = {fmt(item.total_ht)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
