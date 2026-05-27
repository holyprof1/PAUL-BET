'use client'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { db } from '@/lib/firebase/client'
import { collection, getDocs, query, orderBy, where } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Invoice } from '@/types'
import { InvoiceStatusBadge } from '@/components/saas/InvoiceStatusBadge'
import { FileText, Plus, Download } from 'lucide-react'
import Link from 'next/link'
import { PDFDownloadLink } from '@react-pdf/renderer'
import { InvoicePDF } from '@/components/saas/InvoicePDF'

export default function InvoicesPage() {
  const searchParams = useSearchParams()
  const agencyFilter = searchParams.get('agency')

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    async function load() {
      const constraints = agencyFilter
        ? [where('agency_id', '==', agencyFilter)]
        : []
      const snap = await getDocs(query(collection(db, COLLECTIONS.INVOICES), ...constraints))
      const invoices = snap.docs
        .map(d => convertDoc<Invoice>(d.id, d.data()))
        .sort((a, b) => {
          const ta = a.created_at ? new Date(a.created_at).getTime() : 0
          const tb = b.created_at ? new Date(b.created_at).getTime() : 0
          return tb - ta
        })
      setInvoices(invoices)
      setLoading(false)
    }
    load()
  }, [agencyFilter])

  const total = invoices.reduce((s, i) => s + i.total_ttc, 0)
  const paid  = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total_ttc, 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Factures {agencyFilter && '(filtrées par agence)'}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {invoices.length} facture{invoices.length > 1 ? 's' : ''} — Total : {total.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA TTC
            {' | '} Encaissé : {paid.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA TTC
          </p>
        </div>
        <Link
          href={agencyFilter ? `/saas-admin/invoices/new?agency=${agencyFilter}` : '/saas-admin/invoices/new'}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
          style={{ background: 'var(--accent)' }}
        >
          <Plus className="h-4 w-4" />
          Nouvelle facture
        </Link>
      </div>

      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
        {/* Entêtes */}
        <div className="grid grid-cols-12 gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-wide border-b"
          style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
          <div className="col-span-2">N° Facture</div>
          <div className="col-span-3">Agence</div>
          <div className="col-span-2">Émission</div>
          <div className="col-span-2">Échéance</div>
          <div className="col-span-1">Montant TTC</div>
          <div className="col-span-1">Statut</div>
          <div className="col-span-1" />
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>Chargement…</div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="h-10 w-10 mx-auto mb-3 opacity-30" style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Aucune facture pour l'instant</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {invoices.map(inv => (
              <div key={inv.id}
                className="grid grid-cols-12 gap-4 items-center px-5 py-3.5 hover:bg-white/5 transition-colors">
                <div className="col-span-2">
                  <span className="text-sm font-mono font-medium" style={{ color: 'var(--accent)' }}>
                    {inv.invoice_number}
                  </span>
                </div>
                <div className="col-span-3 text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  {inv.agency_name}
                </div>
                <div className="col-span-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(inv.issue_date).toLocaleDateString('fr-FR')}
                </div>
                <div className="col-span-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(inv.due_date).toLocaleDateString('fr-FR')}
                </div>
                <div className="col-span-1 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {inv.total_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA
                </div>
                <div className="col-span-1">
                  <InvoiceStatusBadge status={inv.status} />
                </div>
                <div className="col-span-1 flex items-center justify-end gap-2">
                  <Link href={`/saas-admin/invoices/${inv.id}`}
                    className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    Voir
                  </Link>
                  <PDFDownloadLink
                    document={<InvoicePDF invoice={inv} />}
                    fileName={`${inv.invoice_number}.pdf`}
                  >
                    {({ loading: pdfLoading }) => (
                      <button
                        className="p-1.5 rounded-lg transition-colors"
                        style={{ color: 'var(--text-muted)', background: 'var(--bg-surface)' }}
                        title="Télécharger PDF"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </PDFDownloadLink>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
