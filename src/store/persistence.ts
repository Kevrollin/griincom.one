/**
 * Persistence adapter.
 *
 * The application talks to storage only through this interface, so a later
 * production build can swap localStorage for an API-backed adapter without
 * touching screens or business logic.
 *
 * This is a demonstration environment: localStorage is not secure storage.
 */
import type { Database } from '@/types'

export const STORAGE_KEY = 'griincom-one-prototype-v1'
export const SESSION_KEY = `${STORAGE_KEY}:session`
export const SCHEMA_VERSION = 1

export interface PersistedEnvelope {
  schemaVersion: number
  savedAt: string
  db: Database
}

export interface PersistenceAdapter {
  readonly name: string
  load(): Database | null
  save(db: Database): void
  clear(): void
  /** Notify when another tab/window changes the stored data. */
  subscribe(onExternalChange: (db: Database) => void): () => void
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StorageError'
  }
}

/** Upgrades older stored shapes to the current schema. Add steps as the model evolves. */
const MIGRATIONS: Record<number, (db: Database) => Database> = {
  // 1: (db) => ({ ...db, newCollection: [] }),
}

function migrate(env: PersistedEnvelope): Database | null {
  let { db } = env
  let v = env.schemaVersion
  if (v > SCHEMA_VERSION) return null // written by a newer build — ignore safely
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v]
    if (!step) return null
    db = step(db)
    v++
  }
  return db
}

function isDatabase(x: unknown): x is Database {
  const d = x as Database
  return !!d && Array.isArray(d.people) && Array.isArray(d.movements) && Array.isArray(d.lots) && !!d.settings && !!d.counters
}

export class LocalStorageAdapter implements PersistenceAdapter {
  readonly name = 'Browser storage (localStorage)'
  private storage: Storage | null

  constructor(private key = STORAGE_KEY) {
    try {
      const s = window.localStorage
      const probe = `${key}:probe`
      s.setItem(probe, '1')
      s.removeItem(probe)
      this.storage = s
    } catch {
      this.storage = null
    }
  }

  get available() {
    return this.storage !== null
  }

  load(): Database | null {
    if (!this.storage) return null
    try {
      const raw = this.storage.getItem(this.key)
      if (!raw) return null
      const env = JSON.parse(raw) as PersistedEnvelope
      const db = migrate(env)
      return isDatabase(db) ? db : null
    } catch {
      return null
    }
  }

  save(db: Database) {
    if (!this.storage) throw new StorageError('Browser storage is not available (private browsing?). Changes will be lost when this tab closes.')
    const env: PersistedEnvelope = { schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString(), db }
    try {
      this.storage.setItem(this.key, JSON.stringify(env))
    } catch (e) {
      const quota = e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)
      throw new StorageError(
        quota
          ? 'Browser storage is full. Remove some photos or reset the demo data to keep saving changes.'
          : 'Changes could not be saved to browser storage.',
      )
    }
  }

  clear() {
    this.storage?.removeItem(this.key)
  }

  subscribe(onExternalChange: (db: Database) => void) {
    const handler = (e: StorageEvent) => {
      if (e.key !== this.key || !e.newValue) return
      const db = this.load()
      if (db) onExternalChange(db)
    }
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  }
}

/** In-memory fallback used in tests and when storage is unavailable. */
export class MemoryAdapter implements PersistenceAdapter {
  readonly name = 'Memory (not persisted)'
  private db: Database | null = null
  load() {
    return this.db
  }
  save(db: Database) {
    this.db = db
  }
  clear() {
    this.db = null
  }
  subscribe() {
    return () => {}
  }
}
