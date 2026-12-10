import type { Database, ID, Programme, StockLocation, SystemSettings, TxContext, Vehicle } from '@/types'
import { uid } from '@/utils/id'
import { assertValid, BusinessRuleError } from './errors'
import { logActivity, must, requirePermission } from './core'
import { lotBalances } from './stock'

export function updateSettings(db: Database, ctx: TxContext, patch: Partial<SystemSettings>) {
  requirePermission(db, ctx, 'settings.manage')
  Object.assign(db.settings, patch)
  logActivity(db, ctx, { action: 'settings_updated', entityType: 'settings', entityId: 'settings', summary: `Updated system settings (${Object.keys(patch).join(', ')})` })
}

export function upsertLocation(db: Database, ctx: TxContext, id: ID | null, input: Omit<StockLocation, 'id'>) {
  requirePermission(db, ctx, 'settings.manage')
  assertValid({ name: input.name.trim().length < 2 ? 'Enter a location name.' : undefined, code: input.code.trim().length < 2 ? 'Enter a short code.' : undefined })
  if (id) {
    const loc = must(db.locations.find((l) => l.id === id), 'Location')
    if (!input.active && loc.active) {
      const balances = lotBalances(db)
      const holds = db.lots.some((l) => l.locationId === id && (balances.get(l.id) ?? 0) > 0)
      if (holds) throw new BusinessRuleError(`${loc.name} still holds stock. Transfer it out before deactivating.`)
    }
    Object.assign(loc, input)
  } else db.locations.push({ id: uid(), ...input })
  logActivity(db, ctx, { action: 'location_saved', entityType: 'settings', entityId: id ?? 'new', summary: `Saved stock location ${input.name}` })
}

export function upsertVehicle(db: Database, ctx: TxContext, id: ID | null, input: Omit<Vehicle, 'id'>) {
  requirePermission(db, ctx, 'settings.manage')
  assertValid({ registration: input.registration.trim().length < 3 ? 'Enter the registration.' : undefined })
  if (id) Object.assign(must(db.vehicles.find((v) => v.id === id), 'Vehicle'), { ...input, registration: input.registration.toUpperCase() })
  else db.vehicles.push({ id: uid(), ...input, registration: input.registration.toUpperCase() })
  logActivity(db, ctx, { action: 'vehicle_saved', entityType: 'settings', entityId: id ?? 'new', summary: `Saved vehicle ${input.registration.toUpperCase()}` })
}

export function upsertProgramme(db: Database, ctx: TxContext, id: ID | null, input: Omit<Programme, 'id'>) {
  requirePermission(db, ctx, 'settings.manage')
  assertValid({ name: input.name.trim().length < 3 ? 'Enter the programme name.' : undefined, code: input.code.trim().length < 2 ? 'Enter a short code.' : undefined })
  if (id) Object.assign(must(db.programmes.find((p) => p.id === id), 'Programme'), input)
  else db.programmes.push({ id: uid(), ...input })
  logActivity(db, ctx, { action: 'programme_saved', entityType: 'programme', entityId: id ?? 'new', summary: `Saved programme ${input.name}` })
}

export function setTeams(db: Database, ctx: TxContext, teams: string[]) {
  requirePermission(db, ctx, 'settings.manage')
  db.settings.collectionTeams = teams.map((t) => t.trim()).filter(Boolean)
  logActivity(db, ctx, { action: 'settings_updated', entityType: 'settings', entityId: 'teams', summary: 'Updated collection teams' })
}
