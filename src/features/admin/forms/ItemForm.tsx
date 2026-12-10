import type { ID, Item, ItemCategory, ProductionType, Unit } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, FormSection, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { upsertItem } from '@/services/inventory'
import { PermissionNote } from '@/features/common/PermissionNote'
import { ProductThumb } from '@/features/common/entities'
import { ITEM_CATEGORY_LABELS, PRODUCTION_TYPE_LABELS } from '@/data/labels'

/** Add or edit a stock item. Finished products carry catalogue details and an illustrative demo price. */
export function ItemForm({ onClose, itemId, category }: { onClose: () => void; itemId?: ID; category?: ItemCategory }) {
  const db = useDatabase()
  const tx = useTx()
  const existing = db.items.find((i) => i.id === itemId)
  const hasStock = !!existing && db.movements.some((m) => m.itemId === existing.id)
  const { values: v, set, errors, setErrors } = useForm({
    name: existing?.name ?? '',
    sku: existing?.sku ?? '',
    category: existing?.category ?? category ?? ('finished' as ItemCategory),
    unit: existing?.unit ?? ('kg' as Unit),
    minStock: (existing?.minStock ?? 0) as number | '',
    defaultLocationId: existing?.defaultLocationId ?? (category === 'finished' || !category ? 'loc-finished' : 'loc-main'),
    notes: existing?.notes ?? '',
    description: existing?.product?.description ?? '',
    packSizeLabel: existing?.product?.packSizeLabel ?? '',
    productionType: existing?.product?.productionType ?? ('other' as ProductionType),
    demoPriceKes: (existing?.product?.demoPriceKes ?? 0) as number | '',
    active: (existing?.product?.status ?? 'active') === 'active',
  })
  const isProduct = v.category === 'finished'
  const submit = () => {
    const product: Item['product'] = isProduct
      ? {
          description: v.description.trim(),
          packSizeLabel: v.packSizeLabel.trim(),
          image: existing?.product?.image,
          productionType: v.productionType,
          demoPriceKes: Number(v.demoPriceKes) || 0,
          status: v.active ? 'active' : 'discontinued',
          isCoreGriincom: existing?.product?.isCoreGriincom ?? false,
        }
      : undefined
    const r = tx((d, ctx) => upsertItem(d, ctx, existing?.id ?? null, { name: v.name, sku: v.sku, category: v.category, unit: v.unit, minStock: Number(v.minStock) || 0, defaultLocationId: v.defaultLocationId, notes: v.notes, product }), {
      onFieldErrors: setErrors,
      success: (it) => (existing ? `${it.name} updated` : `${it.name} added`),
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} size="lg" title={existing ? `Edit ${existing.name}` : isProduct ? 'Add product' : 'Add stock item'} description={isProduct ? 'Catalogue details used on orders, distributions and reports.' : 'Materials, packaging and supplies tracked in the stock ledger.'} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>{existing ? 'Save changes' : 'Add item'}</Button></>}>
      <div className="space-y-7">
        <PermissionNote permission="settings.manage" />
        {existing?.product?.isCoreGriincom && (
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <ProductThumb item={existing} size="lg" />
            <p className="text-sm text-muted">Core Griincom product. Name and photo follow the company catalogue; demo price and stock settings can be changed.</p>
          </div>
        )}
        <FormSection title="Item">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.name} onChange={(e) => set('name', e.target.value)} />}</Field>
            <Field label="SKU / code" required error={errors.sku}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} className="uppercase" value={v.sku} onChange={(e) => set('sku', e.target.value)} />}</Field>
            <Field label="Category">
              {(id) => (
                <Select id={id} value={v.category} disabled={hasStock} onChange={(e) => set('category', e.target.value as ItemCategory)}>
                  {Object.entries(ITEM_CATEGORY_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Unit" hint={hasStock ? 'Locked — stock has been recorded in this unit.' : undefined}>
              {(id, d) => (
                <Select id={id} aria-describedby={d} value={v.unit} disabled={hasStock} onChange={(e) => set('unit', e.target.value as Unit)}>
                  <option value="kg">Kilograms (kg)</option>
                  <option value="L">Litres (L)</option>
                  <option value="pcs">Pieces (pcs)</option>
                </Select>
              )}
            </Field>
            <Field label="Minimum stock level" error={errors.minStock} hint="An alert is raised when available stock falls below this.">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.minStock} onChange={(x) => set('minStock', x)} suffix={v.unit} />}</Field>
            <Field label="Default location">
              {(id) => (
                <Select id={id} value={v.defaultLocationId} onChange={(e) => set('defaultLocationId', e.target.value)}>
                  {db.locations.filter((l) => l.active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              )}
            </Field>
          </div>
        </FormSection>
        {isProduct && (
          <FormSection title="Catalogue details">
            <Field label="Description" optional>{(id) => <Textarea id={id} rows={3} value={v.description} onChange={(e) => set('description', e.target.value)} />}</Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Pack size" optional>{(id) => <Input id={id} value={v.packSizeLabel} onChange={(e) => set('packSizeLabel', e.target.value)} placeholder="e.g. 50 kg bag" />}</Field>
              <Field label="Production type">
                {(id) => (
                  <Select id={id} value={v.productionType} onChange={(e) => set('productionType', e.target.value as ProductionType)}>
                    {Object.entries(PRODUCTION_TYPE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </Select>
                )}
              </Field>
              <Field label={`Demo price per ${v.unit}`} error={errors.demoPriceKes}>{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.demoPriceKes} onChange={(x) => set('demoPriceKes', x)} suffix="KSh" />}</Field>
            </div>
            <Checkbox checked={v.active} onChange={(c) => set('active', c)} label="Available for orders and distribution" description="Untick to discontinue. Existing stock and history stay on record." />
            <Notice>Prices here are illustrative demonstration values, not Griincom commercial prices. Edit them freely.</Notice>
          </FormSection>
        )}
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
      </div>
    </Sheet>
  )
}
