import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Factory, Pencil, Plus } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Notice } from '@/components/ui/Field'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { itemStockSummary } from '@/services/stock'
import { ProductThumb, linkCls } from '@/features/common/entities'
import { PRODUCTION_TYPE_LABELS } from '@/data/labels'
import { fmtKes, fmtQty } from '@/utils/format'

export function ProductsPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const stock = useMemo(() => itemStockSummary(db), [db])
  const products = db.items.filter((i) => i.category === 'finished').sort((a, b) => Number(!!b.product?.isCoreGriincom) - Number(!!a.product?.isCoreGriincom))
  const produced = (itemId: string) => db.movements.filter((m) => m.itemId === itemId && m.type === 'production_output').reduce((s, m) => s + m.quantity, 0)

  return (
    <div className="space-y-6">
      <Notice title="Demonstration catalogue">Product names and photos follow the Griincom website. Prices, minimum stock levels and quality templates are illustrative and can be edited.</Notice>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((p) => {
          const s = stock.get(p.id)
          return (
            <Card key={p.id} as="article" className="flex flex-col overflow-hidden">
              {p.product?.image ? (
                <img src={p.product.image} alt={p.name} loading="lazy" className="aspect-[16/10] w-full bg-sunken object-cover" />
              ) : (
                <div className="grid aspect-[16/10] place-items-center bg-sunken">
                  <ProductThumb item={p} size="xl" />
                </div>
              )}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    <Link to={`/inventory/items/${p.id}`} className="hover:underline">{p.name}</Link>
                  </h2>
                  {p.product?.status === 'discontinued' ? <Badge>Discontinued</Badge> : p.product?.isCoreGriincom ? <Badge tone="green">Core product</Badge> : <Badge tone="blue">Additional</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted">{p.sku} · {p.product?.packSizeLabel || p.unit} · {p.product ? PRODUCTION_TYPE_LABELS[p.product.productionType] : ''}</p>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-2">{p.product?.description}</p>
                <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                  <div>
                    <dt className="text-muted">Available</dt>
                    <dd className={s?.belowMin ? 'font-semibold text-danger-700' : 'font-semibold'}>{fmtQty(s?.available ?? 0, p.unit)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Produced to date</dt>
                    <dd className="font-semibold">{fmtQty(produced(p.id), p.unit)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Demo price</dt>
                    <dd className="font-semibold">{fmtKes(p.product?.demoPriceKes)}/{p.unit}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" icon={Pencil} onClick={() => openForm('item', { itemId: p.id })}>Edit</Button>
                  <Button size="sm" variant="ghost" icon={Factory} onClick={() => openForm('batch')}>Produce</Button>
                </div>
              </div>
            </Card>
          )
        })}
        <button type="button" onClick={() => openForm('item', { category: 'finished' })} className="card flex min-h-64 flex-col items-center justify-center gap-2 border-dashed text-muted hover:border-brand-300 hover:text-brand-800">
          <Plus className="size-6" aria-hidden />
          <span className="text-sm font-medium">Add a product</span>
          <span className="max-w-56 text-center text-xs">For by-products or new lines. Core Griincom products stay as listed.</span>
        </button>
      </div>
      <Card>
        <CardHeader title="Production processes" description="Stages are copied into each new batch as a checklist" />
        <ul className="grid gap-4 px-5 pb-5 md:grid-cols-2">
          {db.processes.map((p) => (
            <li key={p.id} className="rounded-xl border border-line p-4">
              <p className="font-medium">{p.name}</p>
              <p className="mt-0.5 text-xs text-muted">{p.description}</p>
              <ol className="mt-3 flex flex-wrap gap-1.5">
                {p.stages.map((s, i) => (
                  <li key={s} className="rounded-full bg-sunken px-2.5 py-1 text-xs text-ink-2">
                    {i + 1}. {s}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
        <p className="px-5 pb-5 text-xs text-muted">
          Stage lists are demonstration templates. <Link to="/production/batches" className={linkCls}>See batches</Link>
        </p>
      </Card>
    </div>
  )
}
