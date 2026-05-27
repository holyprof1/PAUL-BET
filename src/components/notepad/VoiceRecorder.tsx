'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, Square, Loader2, CheckCircle2,
  ChevronDown, ChevronUp, Calendar, Clock, AlertTriangle,
  Lightbulb,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { analyzeMeetingTranscript, MeetingAnalysis } from '@/lib/meeting-analysis'
import { SmartTask } from '@/lib/utils'
import { cn } from '@/lib/utils'

// ── Types ──────────────────────────────────────────────────────────────────────
export interface VoiceRecorderResult {
  transcript:    string
  analysis:      MeetingAnalysis
  selectedTasks: SmartTask[]
}

interface Props {
  onValidate: (result: VoiceRecorderResult) => Promise<void>
  onClose:    () => void
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0')
  const s = (seconds % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

const TYPE_CFG = {
  task:     { emoji: '✅', label: 'Tâche',    color: '#4f6ef7', bg: '#eff6ff' },
  meeting:  { emoji: '👥', label: 'Réunion',  color: '#7c3aed', bg: '#f5f3ff' },
  reminder: { emoji: '🔔', label: 'Rappel',   color: '#f59e0b', bg: '#fffbeb' },
  deadline: { emoji: '⚠️', label: 'Deadline', color: '#ef4444', bg: '#fff1f2' },
} as const

const PRIO_CFG = {
  urgent: { label: 'Urgent',  color: '#dc2626' },
  high:   { label: 'Haute',   color: '#ea580c' },
  medium: { label: 'Moyenne', color: '#2563eb' },
  low:    { label: 'Basse',   color: '#16a34a' },
} as const

// ── Waveform animation ─────────────────────────────────────────────────────────
function Waveform({ active }: { active: boolean }) {
  return (
    <div className="flex items-center gap-[3px] h-5">
      {[1, 1.8, 0.8, 1.5, 2, 1.2, 1.6, 0.9, 1.4, 1.8, 0.7, 1.3].map((h, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-full bg-red-500"
          animate={active ? {
            height: [`${h * 4}px`, `${h * 14}px`, `${h * 4}px`],
          } : { height: '3px' }}
          transition={active ? {
            duration: 0.5 + i * 0.05,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: i * 0.04,
          } : { duration: 0.3 }}
        />
      ))}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────────────────
export function VoiceRecorder({ onValidate, onClose }: Props) {
  type Phase = 'idle' | 'recording' | 'processing' | 'results'

  const [phase,           setPhase]           = useState<Phase>('idle')
  const [liveTranscript,  setLiveTranscript]  = useState('')
  const [finalTranscript, setFinalTranscript] = useState('')
  const [analysis,        setAnalysis]        = useState<MeetingAnalysis | null>(null)
  const [selectedTasks,   setSelectedTasks]   = useState<Set<number>>(new Set())
  const [duration,        setDuration]        = useState(0)
  const [showTranscript,  setShowTranscript]  = useState(false)
  const [submitting,      setSubmitting]      = useState(false)
  const [error,           setError]           = useState('')

  const recognitionRef = useRef<any>(null)
  const timerRef       = useRef<ReturnType<typeof setInterval> | null>(null)
  const finalRef       = useRef('')  // always-current transcript

  // ── Init SpeechRecognition ─────────────────────────────────────────────────
  const startRecording = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      setError('La reconnaissance vocale n\'est pas supportée par ce navigateur. Utilisez Chrome ou Edge.')
      return
    }

    finalRef.current = ''
    setFinalTranscript('')
    setLiveTranscript('')
    setDuration(0)
    setError('')

    const rec = new SpeechRecognition()
    rec.continuous      = true
    rec.interimResults  = true
    rec.lang            = 'fr-FR'
    rec.maxAlternatives = 1

    rec.onresult = (e: any) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript
        if (e.results[i].isFinal) {
          finalRef.current += text + ' '
        } else {
          interim += text
        }
      }
      setLiveTranscript(finalRef.current + interim)
    }

    rec.onerror = (e: any) => {
      if (e.error === 'no-speech') return   // silence → on continue
      if (e.error === 'aborted')  return   // arrêt volontaire
      setError(`Erreur microphone : ${e.error}`)
      stopRecording()
    }

    rec.onend = () => {
      // Si toujours en mode recording → relancer automatiquement (Chrome coupe après ~60s)
      if (phaseRef.current === 'recording') {
        try { rec.start() } catch {}
      }
    }

    recognitionRef.current = rec
    rec.start()
    setPhase('recording')

    // Timer
    timerRef.current = setInterval(() => setDuration(d => d + 1), 1000)
  }, [])

  // Ref pour savoir la phase courante dans le closure onend
  const phaseRef = useRef<Phase>('idle')
  useEffect(() => { phaseRef.current = phase }, [phase])

  const stopRecording = useCallback(() => {
    phaseRef.current = 'processing'
    setPhase('processing')
    recognitionRef.current?.stop()
    if (timerRef.current) clearInterval(timerRef.current)

    // Légère pause pour récupérer le dernier fragment
    setTimeout(() => {
      const transcript = finalRef.current.trim()
      setFinalTranscript(transcript)
      if (!transcript) {
        setError('Aucune parole détectée. Vérifiez votre microphone et réessayez.')
        setPhase('idle')
        return
      }
      const result = analyzeMeetingTranscript(transcript)
      setAnalysis(result)
      // Tout sélectionner par défaut
      setSelectedTasks(new Set(result.detectedTasks.map((_, i) => i)))
      setPhase('results')
    }, 600)
  }, [])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  // ── Validation ─────────────────────────────────────────────────────────────
  async function handleValidate() {
    if (!analysis) return
    setSubmitting(true)
    try {
      await onValidate({
        transcript: finalTranscript,
        analysis,
        selectedTasks: analysis.detectedTasks.filter((_, i) => selectedTasks.has(i)),
      })
    } finally {
      setSubmitting(false)
    }
  }

  function toggleTask(i: number) {
    setSelectedTasks(prev => {
      const next = new Set(prev)
      next.has(i) ? next.delete(i) : next.add(i)
      return next
    })
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.25 }}
      className="rounded-2xl border overflow-hidden"
      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-md)' }}
    >
      {/* ── Header ── */}
      <div
        className="flex items-center justify-between px-5 py-3 border-b"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Mic className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Enregistrement de réunion
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-xs px-2 py-1 rounded-lg transition-colors"
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          ✕ Fermer
        </button>
      </div>

      <div className="p-5 space-y-4">

        {/* ── PHASE : IDLE ── */}
        {phase === 'idle' && (
          <div className="flex flex-col items-center gap-4 py-4">
            {error && (
              <div className="w-full flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                {error}
              </div>
            )}
            <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
              Cliquez sur le bouton pour démarrer l'enregistrement de la réunion.<br />
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                La transcription se fait en temps réel • Langue : Français
              </span>
            </p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startRecording}
              className="w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all"
              style={{ background: '#ef4444' }}
            >
              <Mic className="h-7 w-7 text-white" />
            </motion.button>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Démarrer l'enregistrement
            </span>
          </div>
        )}

        {/* ── PHASE : RECORDING ── */}
        {phase === 'recording' && (
          <div className="space-y-4">
            {/* Status bar */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-red-50 border border-red-200">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                <span className="text-sm font-semibold text-red-700">Enregistrement en cours</span>
                <Waveform active={true} />
              </div>
              <span className="text-sm font-mono font-bold text-red-600">{formatDuration(duration)}</span>
            </div>

            {/* Live transcript */}
            <div
              className="rounded-xl p-3 min-h-[80px] max-h-[160px] overflow-y-auto text-sm leading-relaxed"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
            >
              {liveTranscript
                ? <span>{liveTranscript}</span>
                : <span style={{ color: 'var(--text-muted)' }} className="italic">Parlez maintenant… la transcription apparaît ici en temps réel.</span>
              }
            </div>

            {/* Stop button */}
            <div className="flex justify-center">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={stopRecording}
                className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-md"
                style={{ background: '#374151' }}
              >
                <Square className="h-4 w-4" />
                Arrêter et analyser
              </motion.button>
            </div>
          </div>
        )}

        {/* ── PHASE : PROCESSING ── */}
        {phase === 'processing' && (
          <div className="flex flex-col items-center gap-3 py-8">
            <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--accent)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Analyse en cours…</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Extraction des points clés, décisions et actions
            </p>
          </div>
        )}

        {/* ── PHASE : RESULTS ── */}
        {phase === 'results' && analysis && (
          <div className="space-y-4">

            {/* Duration badge */}
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                <Clock className="h-3 w-3" /> Durée : {formatDuration(duration)}
              </span>
              <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                {analysis.detectedTasks.length} action{analysis.detectedTasks.length !== 1 ? 's' : ''} détectée{analysis.detectedTasks.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* ── Synthèse compressée ── */}
            {analysis.bullets.length > 0 ? (
              <div
                className="rounded-xl overflow-hidden border"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {/* Header */}
                <div
                  className="flex items-center justify-between px-4 py-2.5"
                  style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Synthèse
                    </span>
                  </div>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}
                  >
                    {analysis.bullets.length} point{analysis.bullets.length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Bullet list */}
                <div className="px-4 py-3 space-y-2" style={{ background: 'var(--bg-surface)' }}>
                  {analysis.bullets.map((bullet, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <span
                        className="w-1.5 h-1.5 rounded-full mt-[5px] shrink-0"
                        style={{ background: 'var(--accent)' }}
                      />
                      <p
                        className="text-sm font-medium leading-snug"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {bullet}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : analysis.summary ? (
              /* Fallback prose si aucun bullet extrait */
              <div
                className="rounded-xl p-4"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Résumé</span>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {analysis.summary}
                </p>
              </div>
            ) : null}

            {/* ── Tâches à créer (avec checkboxes) ── */}
            {analysis.detectedTasks.length > 0 && (
              <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-subtle)' }}>
                <div
                  className="px-4 py-2.5 flex items-center justify-between"
                  style={{ background: 'var(--accent)', color: '#fff' }}
                >
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    Tâches & événements à créer
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSelectedTasks(new Set(analysis.detectedTasks.map((_, i) => i)))}
                      className="text-xs text-white/70 hover:text-white"
                    >
                      Tout sélectionner
                    </button>
                    <span className="text-white/40">·</span>
                    <button
                      onClick={() => setSelectedTasks(new Set())}
                      className="text-xs text-white/70 hover:text-white"
                    >
                      Aucun
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-gray-700/30">
                  {analysis.detectedTasks.map((t, i) => {
                    const tc   = TYPE_CFG[t.type] || TYPE_CFG.task
                    const pc   = PRIO_CFG[t.priority] || PRIO_CFG.medium
                    const sel  = selectedTasks.has(i)
                    return (
                      <label
                        key={i}
                        className="flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors"
                        style={{ background: sel ? 'var(--accent-light)' : 'var(--bg-surface)' }}
                      >
                        <input
                          type="checkbox"
                          checked={sel}
                          onChange={() => toggleTask(i)}
                          className="mt-0.5 h-4 w-4 rounded accent-blue-600"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="text-xs font-semibold px-1.5 py-0.5 rounded-md"
                              style={{ background: tc.bg, color: tc.color }}
                            >
                              {tc.emoji} {tc.label}
                            </span>
                            <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                              {t.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 flex-wrap">
                            {t.due_date && (
                              <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                                <Calendar className="h-3 w-3" />{t.due_date}
                              </span>
                            )}
                            {t.due_time && (
                              <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                                <Clock className="h-3 w-3" />{t.due_time}
                              </span>
                            )}
                            <span className="text-xs font-medium" style={{ color: pc.color }}>
                              {pc.label}
                            </span>
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Transcript déroulable */}
            <div>
              <button
                onClick={() => setShowTranscript(v => !v)}
                className="flex items-center gap-1.5 text-xs transition-colors"
                style={{ color: 'var(--text-muted)' }}
              >
                {showTranscript ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {showTranscript ? 'Masquer' : 'Voir'} la transcription complète
              </button>
              <AnimatePresence>
                {showTranscript && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div
                      className="mt-2 rounded-xl p-3 text-xs leading-relaxed max-h-40 overflow-y-auto"
                      style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                    >
                      {finalTranscript}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <Button
                onClick={handleValidate}
                disabled={submitting}
                className="flex-1"
              >
                {submitting ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Enregistrement…</>
                ) : (
                  <>✅ Valider et enregistrer {selectedTasks.size > 0 ? `(${selectedTasks.size} tâche${selectedTasks.size > 1 ? 's' : ''})` : ''}</>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => { setPhase('idle'); setAnalysis(null); setLiveTranscript(''); setFinalTranscript('') }}
              >
                Recommencer
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

