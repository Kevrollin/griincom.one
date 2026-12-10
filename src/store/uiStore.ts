import { create } from 'zustand'
import type { ReactNode } from 'react'
import { uid } from '@/utils/id'

export type ToastTone = 'success' | 'error' | 'info' | 'warning'

export interface Toast {
  id: string
  tone: ToastTone
  title: string
  body?: ReactNode
  action?: { label: string; to: string }
}

export interface ConfirmRequest {
  title: string
  body?: ReactNode
  confirmLabel: string
  tone?: 'danger' | 'primary'
  /** Ask the user for a reason (e.g. when cancelling). */
  reason?: { label: string; placeholder?: string; required?: boolean }
  onConfirm: (reason: string) => boolean | void
}

// Form kinds rendered by <FormHost/>. Props are typed per form in FormHost.
export type FormKind =
  | 'person'
  | 'addRole'
  | 'organisation'
  | 'source'
  | 'collection'
  | 'collectionRecord'
  | 'reception'
  | 'batch'
  | 'batchInput'
  | 'batchOutput'
  | 'inspection'
  | 'order'
  | 'payment'
  | 'dispatch'
  | 'distribution'
  | 'transfer'
  | 'purchase'
  | 'writeOff'
  | 'item'
  | 'programme'
  | 'location'
  | 'vehicle'
  | 'fieldNote'
  | 'editPerson'

export interface OpenForm {
  id: string
  kind: FormKind
  props: Record<string, unknown>
}

interface UiState {
  toasts: Toast[]
  forms: OpenForm[]
  confirm: ConfirmRequest | null
  navOpen: boolean
  searchOpen: boolean
  notificationsOpen: boolean
  helpOpen: boolean
  setHelpOpen: (v: boolean) => void
  pushToast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void
  openForm: (kind: FormKind, props?: Record<string, unknown>) => void
  closeForm: (id?: string) => void
  askConfirm: (c: ConfirmRequest) => void
  closeConfirm: () => void
  setNavOpen: (v: boolean) => void
  setSearchOpen: (v: boolean) => void
  setNotificationsOpen: (v: boolean) => void
}

export const useUi = create<UiState>()((set, get) => ({
  toasts: [],
  forms: [],
  confirm: null,
  navOpen: false,
  searchOpen: false,
  notificationsOpen: false,
  helpOpen: false,
  setHelpOpen: (v) => set({ helpOpen: v, navOpen: false }),
  pushToast: (t) => {
    const id = uid()
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] })
    setTimeout(() => get().dismissToast(id), t.tone === 'error' ? 7000 : 4500)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  openForm: (kind, props = {}) => set({ forms: [...get().forms, { id: uid(), kind, props }], navOpen: false, searchOpen: false }),
  closeForm: (id) => {
    const forms = get().forms
    set({ forms: id ? forms.filter((f) => f.id !== id) : forms.slice(0, -1) })
  },
  askConfirm: (c) => set({ confirm: c }),
  closeConfirm: () => set({ confirm: null }),
  setNavOpen: (v) => set({ navOpen: v }),
  setSearchOpen: (v) => set({ searchOpen: v }),
  setNotificationsOpen: (v) => set({ notificationsOpen: v }),
}))

export const toast = {
  success: (title: string, body?: ReactNode, action?: Toast['action']) => useUi.getState().pushToast({ tone: 'success', title, body, action }),
  error: (title: string, body?: ReactNode) => useUi.getState().pushToast({ tone: 'error', title, body }),
  info: (title: string, body?: ReactNode, action?: Toast['action']) => useUi.getState().pushToast({ tone: 'info', title, body, action }),
  warning: (title: string, body?: ReactNode) => useUi.getState().pushToast({ tone: 'warning', title, body }),
}
