import {
  Document, Page, Text, View, StyleSheet, Font,
} from '@react-pdf/renderer'
import { Invoice } from '@/types'

const styles = StyleSheet.create({
  page: {
    fontFamily:      'Helvetica',
    fontSize:        10,
    paddingTop:      48,
    paddingBottom:   48,
    paddingHorizontal: 48,
    backgroundColor: '#ffffff',
    color:           '#111827',
  },
  // ── Header ──
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems:     'flex-start',
    marginBottom:   40,
  },
  brandBlock: { gap: 2 },
  brandName:  { fontSize: 18, fontFamily: 'Helvetica-Bold', color: '#111827' },
  brandSub:   { fontSize: 9, color: '#6b7280' },
  invoiceTag: {
    fontSize:        20,
    fontFamily:      'Helvetica-Bold',
    color:           '#4f46e5',
    textAlign:       'right',
  },
  invoiceNumber: {
    fontSize:    10,
    color:       '#6b7280',
    textAlign:   'right',
    marginTop:   2,
  },
  // ── Parties ──
  parties: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
    gap: 24,
  },
  partyBlock: { flex: 1 },
  partyLabel: {
    fontSize:    8,
    fontFamily:  'Helvetica-Bold',
    color:       '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  partyName: { fontSize: 11, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  partyLine: { fontSize: 9,  color: '#374151', marginBottom: 1 },
  // ── Dates ──
  datesRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 32,
    padding: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 4,
  },
  dateItem: { flex: 1 },
  dateLabel: { fontSize: 8, color: '#9ca3af', marginBottom: 2 },
  dateValue: { fontSize: 10, fontFamily: 'Helvetica-Bold' },
  // ── Table ──
  table: { marginBottom: 24 },
  tableHeader: {
    flexDirection:   'row',
    backgroundColor: '#f3f4f6',
    padding:         8,
    borderRadius:    4,
    marginBottom:    4,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical:   6,
    paddingHorizontal: 8,
    borderBottom:      '1px solid #f3f4f6',
  },
  colDesc:  { flex: 4, fontSize: 9 },
  colQty:   { flex: 1, fontSize: 9, textAlign: 'center' },
  colUnit:  { flex: 1.5, fontSize: 9, textAlign: 'right' },
  colTotal: { flex: 1.5, fontSize: 9, textAlign: 'right' },
  colDescH:  { flex: 4, fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#6b7280' },
  colQtyH:   { flex: 1, fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#6b7280', textAlign: 'center' },
  colUnitH:  { flex: 1.5, fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#6b7280', textAlign: 'right' },
  colTotalH: { flex: 1.5, fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#6b7280', textAlign: 'right' },
  // ── Totaux ──
  totalsBlock: {
    alignSelf:       'flex-end',
    width:           220,
    marginBottom:    24,
  },
  totalRow: {
    flexDirection:  'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottom:   '1px solid #f3f4f6',
  },
  totalLabel: { fontSize: 9, color: '#6b7280' },
  totalValue: { fontSize: 9, color: '#111827' },
  grandRow: {
    flexDirection:  'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#4f46e5',
    borderRadius:    4,
    marginTop:       4,
  },
  grandLabel: { fontSize: 11, fontFamily: 'Helvetica-Bold', color: '#ffffff' },
  grandValue: { fontSize: 11, fontFamily: 'Helvetica-Bold', color: '#ffffff' },
  // ── Notes & footer ──
  notes: {
    fontSize:    9,
    color:       '#6b7280',
    marginBottom: 24,
    padding:     12,
    backgroundColor: '#f9fafb',
    borderRadius: 4,
  },
  footer: {
    position:  'absolute',
    bottom:    32,
    left:      48,
    right:     48,
    textAlign: 'center',
    fontSize:  8,
    color:     '#9ca3af',
  },
  statusBadge: {
    alignSelf: 'flex-end',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 24,
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
  },
})

function fmt(n: number) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' FCFA'
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

interface Props {
  invoice: Invoice
}

export function InvoicePDF({ invoice }: Props) {
  const statusColors: Record<string, string> = {
    draft: '#6b7280', sent: '#2563eb', paid: '#16a34a',
  }
  const statusLabels: Record<string, string> = {
    draft: 'BROUILLON', sent: 'ENVOYÉE', paid: 'PAYÉE',
  }

  return (
    <Document>
      <Page size="A4" style={styles.page}>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandBlock}>
            <Text style={styles.brandName}>Magnet Technology</Text>
            <Text style={styles.brandSub}>Agence digitale & SaaS</Text>
          </View>
          <View>
            <Text style={styles.invoiceTag}>FACTURE</Text>
            <Text style={styles.invoiceNumber}>{invoice.invoice_number}</Text>
          </View>
        </View>

        {/* Parties */}
        <View style={styles.parties}>
          <View style={styles.partyBlock}>
            <Text style={styles.partyLabel}>Émetteur</Text>
            <Text style={styles.partyName}>Magnet Technology</Text>
            <Text style={styles.partyLine}>contact@magnet-techci.com</Text>
          </View>
          <View style={styles.partyBlock}>
            <Text style={styles.partyLabel}>Destinataire</Text>
            <Text style={styles.partyName}>{invoice.agency_name}</Text>
            {invoice.notes && <Text style={styles.partyLine}>{invoice.notes}</Text>}
          </View>
        </View>

        {/* Dates */}
        <View style={styles.datesRow}>
          <View style={styles.dateItem}>
            <Text style={styles.dateLabel}>DATE D&apos;ÉMISSION</Text>
            <Text style={styles.dateValue}>{fmtDate(invoice.issue_date)}</Text>
          </View>
          <View style={styles.dateItem}>
            <Text style={styles.dateLabel}>DATE D&apos;ÉCHÉANCE</Text>
            <Text style={styles.dateValue}>{fmtDate(invoice.due_date)}</Text>
          </View>
          {invoice.paid_date && (
            <View style={styles.dateItem}>
              <Text style={styles.dateLabel}>DATE DE PAIEMENT</Text>
              <Text style={styles.dateValue}>{fmtDate(invoice.paid_date)}</Text>
            </View>
          )}
          <View style={styles.dateItem}>
            <Text style={styles.dateLabel}>STATUT</Text>
            <Text style={{ ...styles.dateValue, color: statusColors[invoice.status] }}>
              {statusLabels[invoice.status]}
            </Text>
          </View>
        </View>

        {/* Tableau des lignes */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.colDescH}>Description</Text>
            <Text style={styles.colQtyH}>Qté</Text>
            <Text style={styles.colUnitH}>P.U. HT</Text>
            <Text style={styles.colTotalH}>Total HT</Text>
          </View>
          {invoice.items.map((item, i) => (
            <View key={i} style={styles.tableRow}>
              <Text style={styles.colDesc}>{item.description}</Text>
              <Text style={styles.colQty}>{item.quantity}</Text>
              <Text style={styles.colUnit}>{fmt(item.unit_price_ht)}</Text>
              <Text style={styles.colTotal}>{fmt(item.total_ht)}</Text>
            </View>
          ))}
        </View>

        {/* Totaux */}
        <View style={styles.totalsBlock}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Sous-total HT</Text>
            <Text style={styles.totalValue}>{fmt(invoice.subtotal_ht)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TVA ({invoice.tva_rate}%)</Text>
            <Text style={styles.totalValue}>{fmt(invoice.tva_amount)}</Text>
          </View>
          <View style={styles.grandRow}>
            <Text style={styles.grandLabel}>Total TTC</Text>
            <Text style={styles.grandValue}>{fmt(invoice.total_ttc)}</Text>
          </View>
        </View>

        {/* Notes */}
        {invoice.notes && (
          <View style={styles.notes}>
            <Text style={{ fontFamily: 'Helvetica-Bold', marginBottom: 4 }}>Notes</Text>
            <Text>{invoice.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <Text style={styles.footer}>
          Magnet Technology — {invoice.invoice_number} — Merci de votre confiance
        </Text>

      </Page>
    </Document>
  )
}
