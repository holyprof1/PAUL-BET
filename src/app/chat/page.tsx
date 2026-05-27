'use client'
import { useEffect, useState, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  collection, addDoc, updateDoc, doc, getDocs, getDoc,
  onSnapshot, query, where, orderBy, serverTimestamp,
  increment,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { AppLayout } from '@/components/layout/AppLayout'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { getInitials } from '@/lib/utils'
import { Send, MessageSquare, Search } from 'lucide-react'
import { User, Chat, ChatMessage } from '@/types'

export default function ChatPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const searchParams = useSearchParams()

  const [members,       setMembers]       = useState<User[]>([])
  const [chats,         setChats]         = useState<Chat[]>([])
  const [activeChat,    setActiveChat]    = useState<Chat | null>(null)
  const [activeMember,  setActiveMember]  = useState<User | null>(null)
  const [messages,      setMessages]      = useState<ChatMessage[]>([])
  const [input,         setInput]         = useState('')
  const [sending,       setSending]       = useState(false)
  const [search,        setSearch]        = useState('')

  const messagesEndRef  = useRef<HTMLDivElement>(null)
  const unsubMsgsRef    = useRef<(() => void) | null>(null)
  const unsubChatsRef   = useRef<(() => void) | null>(null)
  const textareaRef     = useRef<HTMLTextAreaElement>(null)

  // ── Charger membres + s'abonner aux chats ──────────────────────────────────
  useEffect(() => {
    if (authLoading || !user) return

    if (!agencyId) return
    getDocs(query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId))).then(snap => {
      const list = snap.docs
        .map(d => convertDoc<User>(d.id, d.data()))
        .filter(u => u.id !== user.id && u.is_active !== false)
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
      setMembers(list)
    })

    const q = query(collection(db, COLLECTIONS.CHATS), where('participants', 'array-contains', user.id))
    unsubChatsRef.current = onSnapshot(q, snap => {
      const list = snap.docs
        .map(d => convertDoc<Chat>(d.id, d.data()))
        .sort((a, b) => {
          const ta = a.last_message_at ? new Date(a.last_message_at).getTime() : 0
          const tb = b.last_message_at ? new Date(b.last_message_at).getTime() : 0
          return tb - ta
        })
      setChats(list)
    }, () => {})

    return () => {
      unsubMsgsRef.current?.()
      unsubChatsRef.current?.()
    }
  }, [authLoading])

  // Sync activeChat avec la liste live (pour les unread_counts à jour)
  useEffect(() => {
    if (!activeChat) return
    const updated = chats.find(c => c.id === activeChat.id)
    if (updated) setActiveChat(updated)
  }, [chats])

  // Ouvre automatiquement le chat si ?id= est présent dans l'URL (ex: depuis une notification)
  useEffect(() => {
    const chatId = searchParams.get('id')
    if (!chatId || !user || chats.length === 0) return
    // Évite de rouvrir si déjà actif
    if (activeChat?.id === chatId) return
    const chat = chats.find(c => c.id === chatId)
    if (chat) {
      const otherUserId = chat.participants.find(p => p !== user.id)
      const member = members.find(m => m.id === otherUserId) || null
      setActiveMember(member)
      setActiveChat(chat)
      // Remettre à zéro les non-lus
      if ((chat.unread_counts?.[user.id] || 0) > 0) {
        updateDoc(doc(db, COLLECTIONS.CHATS, chat.id), {
          [`unread_counts.${user.id}`]: 0,
        }).catch(() => null)
      }
      // S'abonner aux messages
      unsubMsgsRef.current?.()
      const msgsQ = query(
        collection(db, COLLECTIONS.CHATS, chat.id, COLLECTIONS.MESSAGES),
        orderBy('created_at', 'asc'),
      )
      unsubMsgsRef.current = onSnapshot(msgsQ, snap => {
        setMessages(snap.docs.map(d => convertDoc<ChatMessage>(d.id, d.data())))
      }, () => {})
    }
  }, [chats, members, searchParams])

  // Scroll en bas à chaque nouveau message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Ouvrir / créer un DM ───────────────────────────────────────────────────
  async function openChat(member: User) {
    if (!user) return
    setActiveMember(member)

    const dmKey = [user.id, member.id].sort().join('_')
    let chat = chats.find(c => c.dm_key === dmKey)

    if (!chat) {
      const ref = await addDoc(collection(db, COLLECTIONS.CHATS), {
        participants:       [user.id, member.id],
        dm_key:             dmKey,
        participant_names:  { [user.id]: user.full_name,    [member.id]: member.full_name },
        participant_avatars:{ [user.id]: user.avatar_url || '', [member.id]: member.avatar_url || '' },
        last_message:       null,
        last_sender_id:     null,
        last_message_at:    null,
        unread_counts:      { [user.id]: 0, [member.id]: 0 },
        agency_id:          agencyId,
        created_at:         serverTimestamp(),
      })
      chat = {
        id: ref.id, participants: [user.id, member.id], dm_key: dmKey,
        participant_names:  { [user.id]: user.full_name,    [member.id]: member.full_name },
        participant_avatars:{ [user.id]: user.avatar_url || '', [member.id]: member.avatar_url || '' },
        unread_counts:      { [user.id]: 0, [member.id]: 0 },
        created_at: new Date().toISOString(),
      }
    }

    setActiveChat(chat)

    // Remettre à zéro les non-lus de l'utilisateur courant
    if ((chat.unread_counts?.[user.id] || 0) > 0) {
      await updateDoc(doc(db, COLLECTIONS.CHATS, chat.id), {
        [`unread_counts.${user.id}`]: 0,
      })
    }

    // S'abonner aux messages
    unsubMsgsRef.current?.()
    const msgsQ = query(
      collection(db, COLLECTIONS.CHATS, chat.id, COLLECTIONS.MESSAGES),
      orderBy('created_at', 'asc'),
    )
    unsubMsgsRef.current = onSnapshot(msgsQ, snap => {
      setMessages(snap.docs.map(d => convertDoc<ChatMessage>(d.id, d.data())))
    }, () => {})

    textareaRef.current?.focus()
  }

  // ── Envoyer un message ─────────────────────────────────────────────────────
  async function sendMessage() {
    if (!input.trim() || !activeChat || !user || sending) return
    const content = input.trim()
    setInput('')
    setSending(true)

    try {
      const otherUserId = activeChat.participants.find(p => p !== user.id)!

      await addDoc(collection(db, COLLECTIONS.CHATS, activeChat.id, COLLECTIONS.MESSAGES), {
        sender_id:   user.id,
        sender_name: user.full_name,
        content,
        created_at:  serverTimestamp(),
        read_by:     [user.id],
      })

      await updateDoc(doc(db, COLLECTIONS.CHATS, activeChat.id), {
        last_message:                   content,
        last_sender_id:                 user.id,
        last_message_at:                serverTimestamp(),
        [`unread_counts.${otherUserId}`]: increment(1),
      })

      // Notification pour le destinataire
      await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
        user_id:    otherUserId,
        title:      `💬 Message de ${user.full_name}`,
        message:    content.length > 80 ? content.slice(0, 80) + '…' : content,
        type:       'info',
        read:       false,
        task_id:    null,
        chat_id:    activeChat.id,
        created_at: serverTimestamp(),
      })
    } catch (err) {
      console.error(err)
    } finally {
      setSending(false)
    }
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function getUnread(memberId: string): number {
    if (!user) return 0
    const dmKey = [user.id, memberId].sort().join('_')
    return chats.find(c => c.dm_key === dmKey)?.unread_counts?.[user.id] ?? 0
  }

  function getLastMsg(memberId: string): string {
    if (!user) return ''
    const dmKey = [user.id, memberId].sort().join('_')
    const chat = chats.find(c => c.dm_key === dmKey)
    if (!chat?.last_message) return ''
    const preview = chat.last_message.length > 38 ? chat.last_message.slice(0, 38) + '…' : chat.last_message
    return chat.last_sender_id === user.id ? `Vous : ${preview}` : preview
  }

  function formatTime(iso: string): string {
    if (!iso) return ''
    const d = new Date(iso)
    const now = new Date()
    const isToday = d.toDateString() === now.toDateString()
    if (isToday) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
  }

  const filtered = members
    .filter(m => m.full_name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const dmKeyA = [user?.id, a.id].sort().join('_')
      const dmKeyB = [user?.id, b.id].sort().join('_')
      const chatA = chats.find(c => c.dm_key === dmKeyA)
      const chatB = chats.find(c => c.dm_key === dmKeyB)
      const ta = chatA?.last_message_at ? new Date(chatA.last_message_at).getTime() : 0
      const tb = chatB?.last_message_at ? new Date(chatB.last_message_at).getTime() : 0
      return tb - ta
    })

  // ── Rendu ──────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <div className="-m-6 flex overflow-hidden" style={{ height: '100vh' }}>

        {/* ── Panneau gauche : liste des membres ── */}
        <div className="w-80 border-r border-gray-200 bg-white flex flex-col shrink-0">

          {/* En-tête */}
          <div className="px-4 pt-5 pb-3 border-b border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Messages</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Rechercher un membre…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Liste */}
          <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-10">Aucun membre trouvé</p>
            ) : filtered.map(member => {
              const unread   = getUnread(member.id)
              const lastMsg  = getLastMsg(member.id)
              const isActive = activeMember?.id === member.id
              return (
                <button
                  key={member.id}
                  onClick={() => openChat(member)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors text-left ${
                    isActive ? 'bg-blue-50 border-r-2 border-blue-600' : ''
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={member.avatar_url} />
                      <AvatarFallback className="bg-gradient-to-br from-blue-400 to-blue-600 text-white text-sm font-semibold">
                        {getInitials(member.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    {unread > 0 && (
                      <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm truncate ${unread > 0 ? 'font-bold text-gray-900' : 'font-medium text-gray-800'}`}>
                      {member.full_name}
                    </p>
                    {lastMsg && (
                      <p className={`text-xs truncate mt-0.5 ${unread > 0 ? 'text-gray-700 font-medium' : 'text-gray-400'}`}>
                        {lastMsg}
                      </p>
                    )}
                  </div>
                  {unread > 0 && (
                    <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* ── Panneau droit : fenêtre de chat ── */}
        {activeChat && activeMember ? (
          <div className="flex-1 flex flex-col bg-gray-50 min-w-0">

            {/* Header */}
            <div className="px-5 py-3.5 bg-white border-b border-gray-200 flex items-center gap-3 shrink-0 shadow-sm">
              <Avatar className="h-9 w-9">
                <AvatarImage src={activeMember.avatar_url} />
                <AvatarFallback className="bg-gradient-to-br from-blue-400 to-blue-600 text-white text-sm font-semibold">
                  {getInitials(activeMember.full_name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-semibold text-gray-900 text-sm">{activeMember.full_name}</p>
              </div>
            </div>

            {/* Zone messages */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-2">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center py-16">
                  <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center mb-3">
                    <MessageSquare className="h-7 w-7 text-blue-400" />
                  </div>
                  <p className="text-gray-500 font-medium text-sm">Aucun message pour l'instant</p>
                  <p className="text-gray-400 text-xs mt-1">Dites bonjour à {activeMember.full_name} !</p>
                </div>
              )}

              {messages.map((msg, i) => {
                const isMine    = msg.sender_id === user?.id
                const prevSame  = i > 0 && messages[i - 1].sender_id === msg.sender_id
                const nextSame  = i < messages.length - 1 && messages[i + 1].sender_id === msg.sender_id
                const showTime  = !nextSame || (i === messages.length - 1)

                return (
                  <div key={msg.id} className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${prevSame ? 'mt-0.5' : 'mt-3'}`}>
                    {/* Avatar de l'autre personne */}
                    {!isMine && (
                      <div className="w-7 h-7 shrink-0 mb-0.5">
                        {!prevSame ? (
                          <Avatar className="h-7 w-7">
                            <AvatarImage src={activeMember.avatar_url} />
                            <AvatarFallback className="bg-gradient-to-br from-blue-400 to-blue-600 text-white text-[10px] font-bold">
                              {getInitials(activeMember.full_name)}
                            </AvatarFallback>
                          </Avatar>
                        ) : <div className="w-7 h-7" />}
                      </div>
                    )}

                    <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[68%]`}>
                      <div className={`px-4 py-2.5 text-sm leading-relaxed break-words ${
                        isMine
                          ? `bg-blue-600 text-white ${prevSame ? 'rounded-2xl rounded-tr-md' : 'rounded-2xl rounded-tr-sm'}`
                          : `bg-white text-gray-900 shadow-sm border border-gray-100 ${prevSame ? 'rounded-2xl rounded-tl-md' : 'rounded-2xl rounded-tl-sm'}`
                      }`}>
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                      {showTime && (
                        <p className="text-[10px] text-gray-400 mt-1 px-1">
                          {formatTime(msg.created_at)}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Zone de saisie */}
            <div className="px-4 py-3 bg-white border-t border-gray-200 flex items-end gap-2 shrink-0">
              <textarea
                ref={textareaRef}
                className="flex-1 px-4 py-2.5 text-sm border border-gray-200 rounded-2xl resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 min-h-[42px] max-h-32"
                placeholder={`Message à ${activeMember.full_name}…`}
                rows={1}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
                }}
              />
              <Button
                size="icon"
                className="h-10 w-10 rounded-full shrink-0 bg-blue-600 hover:bg-blue-700"
                onClick={sendMessage}
                disabled={!input.trim() || sending}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>

          </div>
        ) : (
          /* État vide */
          <div className="flex-1 flex flex-col items-center justify-center bg-gray-50 text-center">
            <div className="w-20 h-20 bg-blue-50 rounded-3xl flex items-center justify-center mb-5">
              <MessageSquare className="h-10 w-10 text-blue-400" />
            </div>
            <h3 className="text-xl font-bold text-gray-700 mb-2">Vos messages</h3>
            <p className="text-gray-400 text-sm max-w-xs">
              Sélectionnez un membre dans la liste pour commencer à discuter en temps réel.
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
