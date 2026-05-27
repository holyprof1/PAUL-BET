import { create } from 'zustand'

interface ChatState {
  unreadCount: number
  setUnreadCount: (n: number) => void
}

export const useChatStore = create<ChatState>((set) => ({
  unreadCount: 0,
  setUnreadCount: (unreadCount) => set({ unreadCount }),
}))
