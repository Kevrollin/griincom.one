/**
 * Central application store.
 *
 * All business changes go through `transact`, which runs a service function
 * against an Immer draft. If the service throws, the draft is discarded — so a
 * failed transaction can never leave stock half-updated. On success the new
 * state is saved through the persistence adapter.
 */
import { create } from 'zustand'
import { produce, setAutoFreeze } from 'immer'
import type { Database, ID, TxContext } from '@/types'
import { createSeedDatabase, SEED_VERSION, USERS } from '@/data/seed'
import { LocalStorageAdapter, MemoryAdapter, SESSION_KEY, StorageError, type PersistenceAdapter } from './persistence'

setAutoFreeze(true)

export interface TourState {
  active: boolean
  expanded: boolean
  step: number
  startedAt: string | null
  /** Records created during the walkthrough, e.g. { receptionId, batchId }. */
  refs: Record<string, ID>
  done: number[]
}

export interface Session {
  currentUserId: ID
  tour: TourState
  welcomeSeen: boolean
}

export interface StorageStatus {
  ok: boolean
  adapter: string
  message?: string
  lastSavedAt?: string
}

interface AppState {
  db: Database
  session: Session
  storage: StorageStatus
  /** Run a business transaction atomically. Throws (and changes nothing) on failure. */
  transact: <T>(fn: (db: Database, ctx: TxContext) => T) => T
  resetDemo: () => void
  setCurrentUser: (id: ID) => void
  markNotificationsRead: (ids?: ID[]) => void
  updateTour: (patch: Partial<TourState> | ((t: TourState) => Partial<TourState>)) => void
  setWelcomeSeen: () => void
  replaceDatabase: (db: Database) => void
}

const defaultTour = (): TourState => ({ active: false, expanded: true, step: 0, startedAt: null, refs: {}, done: [] })

function loadSession(): Session {
  const fallback: Session = { currentUserId: USERS[0].id, tour: defaultTour(), welcomeSeen: false }
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return fallback
    const s = JSON.parse(raw) as Partial<Session>
    return { ...fallback, ...s, tour: { ...defaultTour(), ...(s.tour ?? {}) } }
  } catch {
    return fallback
  }
}

function saveSession(s: Session) {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  } catch {
    /* session preferences are optional */
  }
}

const adapter: PersistenceAdapter = (() => {
  if (typeof window === 'undefined') return new MemoryAdapter()
  const ls = new LocalStorageAdapter()
  return ls.available ? ls : new MemoryAdapter()
})()

function initialDatabase(): { db: Database; storage: StorageStatus } {
  const stored = adapter.load()
  if (stored && stored.meta?.seedVersion === SEED_VERSION) {
    return { db: stored, storage: { ok: true, adapter: adapter.name } }
  }
  const db = createSeedDatabase(new Date())
  try {
    adapter.save(db)
    return { db, storage: { ok: adapter instanceof LocalStorageAdapter, adapter: adapter.name, lastSavedAt: new Date().toISOString(), message: adapter instanceof MemoryAdapter ? 'Browser storage is unavailable — changes will not survive a refresh.' : undefined } }
  } catch (e) {
    return { db, storage: { ok: false, adapter: adapter.name, message: (e as Error).message } }
  }
}

const init = initialDatabase()
const initialSession = loadSession()
if (!init.db.users.some((u) => u.id === initialSession.currentUserId)) initialSession.currentUserId = init.db.users[0].id

export const useAppStore = create<AppState>()((set, get) => ({
  db: init.db,
  session: initialSession,
  storage: init.storage,

  transact: (fn) => {
    const ctx: TxContext = { userId: get().session.currentUserId, now: new Date().toISOString() }
    let result: ReturnType<typeof fn> | undefined
    const next = produce(get().db, (draft) => {
      result = fn(draft as Database, ctx)
    })
    set({ db: next })
    try {
      adapter.save(next)
      set({ storage: { ok: true, adapter: adapter.name, lastSavedAt: ctx.now } })
    } catch (e) {
      set({ storage: { ok: false, adapter: adapter.name, message: e instanceof StorageError ? e.message : 'Could not save changes.' } })
    }
    return result as ReturnType<typeof fn>
  },

  resetDemo: () => {
    const db = createSeedDatabase(new Date())
    adapter.clear()
    let storage: StorageStatus
    try {
      adapter.save(db)
      storage = { ok: true, adapter: adapter.name, lastSavedAt: new Date().toISOString() }
    } catch (e) {
      storage = { ok: false, adapter: adapter.name, message: (e as Error).message }
    }
    const session: Session = { ...get().session, tour: defaultTour() }
    saveSession(session)
    set({ db, storage, session })
  },

  replaceDatabase: (db) => {
    try {
      adapter.save(db)
      set({ db, storage: { ok: true, adapter: adapter.name, lastSavedAt: new Date().toISOString() } })
    } catch (e) {
      set({ db, storage: { ok: false, adapter: adapter.name, message: (e as Error).message } })
    }
  },

  setCurrentUser: (id) => {
    const session = { ...get().session, currentUserId: id }
    saveSession(session)
    set({ session })
  },

  markNotificationsRead: (ids) => {
    const next = produce(get().db, (d) => {
      for (const n of d.notifications) if (!ids || ids.includes(n.id)) n.read = true
    })
    set({ db: next })
    try {
      adapter.save(next)
    } catch {
      /* non-critical */
    }
  },

  updateTour: (patch) => {
    const cur = get().session
    const p = typeof patch === 'function' ? patch(cur.tour) : patch
    const session = { ...cur, tour: { ...cur.tour, ...p } }
    saveSession(session)
    set({ session })
  },

  setWelcomeSeen: () => {
    const session = { ...get().session, welcomeSeen: true }
    saveSession(session)
    set({ session })
  },
}))

// Keep several open tabs in step.
adapter.subscribe((db) => useAppStore.setState({ db }))

export const storageAdapterName = adapter.name

// ─── Convenience hooks ──────────────────────────────────────────────────────

export const useDb = <T,>(selector: (db: Database) => T): T => useAppStore((s) => selector(s.db))
export const useCurrentUser = () =>
  useAppStore((s) => s.db.users.find((u) => u.id === s.session.currentUserId) ?? s.db.users[0])
