'use client'
import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface TruncatedTextProps {
  text: string
  maxChars?: number
  label?: string          // titre du popup (ex: "Caption")
  className?: string
  moreClassName?: string  // style du bouton "voir plus"
}

/**
 * Affiche `text` tronqué à `maxChars` caractères.
 * Si le texte dépasse, un bouton "voir plus" ouvre un Dialog avec le texte complet.
 */
export function TruncatedText({
  text,
  maxChars = 80,
  label,
  className = '',
  moreClassName = '',
}: TruncatedTextProps) {
  const [open, setOpen] = useState(false)

  if (!text) return null

  if (text.length <= maxChars) {
    return <span className={className}>{text}</span>
  }

  return (
    <>
      <span className={className}>
        {text.slice(0, maxChars).trimEnd()}…{' '}
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setOpen(true) }}
          className={`inline text-blue-500 hover:text-blue-700 font-medium underline-offset-2 hover:underline whitespace-nowrap text-[0.7rem] ${moreClassName}`}
        >
          voir plus
        </button>
      </span>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          {label && (
            <DialogHeader>
              <DialogTitle className="text-sm font-semibold text-gray-700">{label}</DialogTitle>
            </DialogHeader>
          )}
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap pt-1">
            {text}
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}
