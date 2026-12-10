/**
 * Store-level checks with a simulated browser: real LocalStorageAdapter over an
 * in-memory Storage, and a "refresh" by re-importing the store module.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '@/store/persistence'
import { receiveWaste } from '@/services/waste'
import { createSeedDatabase } from '@/data/seed'

class FakeStorage implements Storage {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
}

const storage = new FakeStorage()
const g = globalThis as unknown as { window?: unknown }

beforeAll(() => {
  g.window = { localStorage: storage, addEventListener: () => {}, removeEventListener: () => {} }
})
afterAll(() => {
  delete g.window
})

/** Simulates a page load: a fresh module instance reads whatever is in storage. */
async function loadStore() {
  vi.resetModules()
  const mod = await import('@/store/appStore')
  return mod.useAppStore
}

function receive(store: Awaited<ReturnType<typeof loadStore>>, accepted: number, vehicleReg = 'KDA 123B') {
  return store.getState().transact((d, ctx) =>
    receiveWaste(d, ctx, { sourceId: d.wasteSources[0].id, wasteItemId: 'itm-rw-fruitveg', vehicleReg, grossKg: 1000 + accepted, tareKg: 1000, acceptedKg: accepted, rejectedKg: 0, contamination: 'none', rejectionReason: '', receivedAt: ctx.now, locationId: 'loc-receiving', notes: '' }),
  )
}

describe('Browser persistence (localStorage) through the app store', () => {
  beforeEach(() => storage.clear())

  it('first load seeds the demo scenario and saves it under the versioned key', async () => {
    const store = await loadStore()
    const raw = storage.getItem(STORAGE_KEY)
    expect(STORAGE_KEY).toContain('griincom-one-prototype-v1')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!).schemaVersion).toBeGreaterThan(0)
    expect(store.getState().storage.ok).toBe(true)
  })

  it('23. a recorded transaction survives a refresh', async () => {
    let store = await loadStore()
    const seedCount = store.getState().db.receptions.length
    const rec = receive(store, 432)
    store = await loadStore() // refresh
    const db = store.getState().db
    expect(db.receptions.length).toBe(seedCount + 1)
    expect(db.receptions.some((r) => r.id === rec.id && r.acceptedKg === 432)).toBe(true)
    expect(db.lots.some((l) => l.id === rec.lotId)).toBe(true)
  })

  it('20. a failed transaction changes neither memory nor storage', async () => {
    const store = await loadStore()
    const before = store.getState().db
    const savedBefore = storage.getItem(STORAGE_KEY)
    expect(() => receive(store, 100, '')).toThrow()
    expect(store.getState().db).toBe(before)
    expect(storage.getItem(STORAGE_KEY)).toBe(savedBefore)
  })

  it('24. reset demo data restores the original scenario and it stays restored after refresh', async () => {
    let store = await loadStore()
    const fresh = createSeedDatabase(new Date())
    receive(store, 250)
    receive(store, 260)
    expect(store.getState().db.receptions.length).toBe(fresh.receptions.length + 2)
    store.getState().resetDemo()
    expect(store.getState().db.receptions.length).toBe(fresh.receptions.length)
    expect(store.getState().session.tour.active).toBe(false)
    store = await loadStore()
    const db = store.getState().db
    expect(db.receptions.length).toBe(fresh.receptions.length)
    expect(db.people.map((p) => p.ref)).toEqual(fresh.people.map((p) => p.ref))
    expect(db.orders.map((o) => o.ref)).toEqual(fresh.orders.map((o) => o.ref))
  })

  it('a corrupted saved file falls back to the seed instead of crashing', async () => {
    storage.setItem(STORAGE_KEY, '{not json')
    const store = await loadStore()
    expect(store.getState().db.people.length).toBeGreaterThan(0)
  })
})
