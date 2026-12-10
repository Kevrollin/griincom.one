/**
 * Demonstration dataset.
 *
 * DEMO DATA — every name, figure and price here is synthetic and illustrative.
 * None of it represents Griincom's actual operations, yields or prices.
 *
 * Reference data (users, products, locations…) is declared directly. All
 * operational history is then *replayed through the real transaction services*
 * at timestamps relative to today, so every link — source → collection →
 * reception → lot → batch → inspection → order → dispatch — is genuine and the
 * stock ledger balances exactly as it would in live use.
 */
import type { Database, ID, Item, ProductionProcess, StockLocation, TxContext, User } from '@/types'
import { addDaysKey, nairobiDateKey, nairobiToIso } from '@/utils/dates'
import { registerPerson, emptyFarmer, addFieldNote, type PersonInput } from '@/services/people'
import { createSource, scheduleCollection, startCollection, recordCollection, receiveWaste, cancelCollection, setSourceStatus } from '@/services/waste'
import { createBatch, addBatchInput, completeBatch, recordInspection, toggleStage } from '@/services/production'
import { createOrder, confirmOrder, recordPayment, dispatchOrder, cancelOrder, recordDistribution, mockMpesaRef } from '@/services/orders'
import { receivePurchase, transferStock, recordStockCount, decideAdjustment, requestWriteOff } from '@/services/inventory'
import { registerOrganisation } from '@/services/people'
import { lotView } from '@/services/stock'

export const SEED_VERSION = 3

const IMG = 'assets/griincom'

export const USERS: User[] = [
  { id: 'usr-admin', name: 'Winnie Atieno', role: 'administrator', title: 'Systems Administrator', phone: '0711 000 101' },
  { id: 'usr-mgmt', name: 'David Mutua', role: 'management', title: 'Operations Manager', phone: '0711 000 102' },
  { id: 'usr-ops', name: 'Hassan Odhiambo', role: 'operations', title: 'Waste Operations Officer', phone: '0711 000 103' },
  { id: 'usr-prod', name: 'Nancy Chebet', role: 'production', title: 'Production Officer', phone: '0711 000 104' },
  { id: 'usr-qc', name: 'Samuel Gitau', role: 'quality', title: 'Quality Officer', phone: '0711 000 105' },
  { id: 'usr-stores', name: 'Beatrice Nduta', role: 'stores', title: 'Stores Officer', phone: '0711 000 106' },
  { id: 'usr-field', name: 'Collins Kiprop', role: 'field', title: 'Farmer Liaison & Field Officer', phone: '0711 000 107' },
]

const LOCATIONS: StockLocation[] = [
  { id: 'loc-receiving', code: 'RRA', name: 'Raw Material Receiving Area', description: 'Weighbridge and sorting bay for incoming waste.', active: true },
  { id: 'loc-production', code: 'PRA', name: 'Production Area', description: 'BSF rearing, composting and processing.', active: true },
  { id: 'loc-finished', code: 'FGS', name: 'Finished Goods Store', description: 'Packed products awaiting sale or distribution.', active: true },
  { id: 'loc-main', code: 'MST', name: 'Main Store', description: 'Packaging, supplies and overflow stock.', active: true },
]

function product(p: Omit<Item, 'category' | 'notes'> & { notes?: string }): Item {
  return { category: 'finished', notes: '', ...p }
}

const ITEMS: Item[] = [
  // Raw waste — enters stock only through a weighed facility reception
  { id: 'itm-rw-fruitveg', sku: 'RW-FVW', name: 'Fruit & vegetable waste', category: 'raw_waste', unit: 'kg', minStock: 0, defaultLocationId: 'loc-receiving', notes: 'Market and household produce waste.' },
  { id: 'itm-rw-food', sku: 'RW-KFW', name: 'Kitchen food waste', category: 'raw_waste', unit: 'kg', minStock: 0, defaultLocationId: 'loc-receiving', notes: 'Hotel, restaurant and school kitchen waste.' },
  { id: 'itm-rw-crop', sku: 'RW-CRP', name: 'Crop residues', category: 'raw_waste', unit: 'kg', minStock: 0, defaultLocationId: 'loc-receiving', notes: 'Stalks, husks and other farm residues.' },
  { id: 'itm-rw-manure', sku: 'RW-MNR', name: 'Livestock manure', category: 'raw_waste', unit: 'kg', minStock: 0, defaultLocationId: 'loc-receiving', notes: '' },
  { id: 'itm-rw-processing', sku: 'RW-FPB', name: 'Food processing by-products', category: 'raw_waste', unit: 'kg', minStock: 0, defaultLocationId: 'loc-receiving', notes: 'Pulp, peels and spent material from processors.' },
  // Other raw materials
  { id: 'itm-rm-sawdust', sku: 'RM-SDT', name: 'Sawdust (carbon bulking agent)', category: 'raw_material', unit: 'kg', minStock: 100, defaultLocationId: 'loc-main', notes: '' },
  { id: 'itm-rm-molasses', sku: 'RM-MOL', name: 'Molasses', category: 'raw_material', unit: 'kg', minStock: 40, defaultLocationId: 'loc-main', notes: '' },
  { id: 'itm-rm-botanical', sku: 'RM-BOT', name: 'Botanical plant material', category: 'raw_material', unit: 'kg', minStock: 0, defaultLocationId: 'loc-main', notes: 'Assorted plant material for extracts (illustrative).' },
  // Packaging
  { id: 'itm-pk-bag50', sku: 'PK-B50', name: '50 kg woven bags', category: 'packaging', unit: 'pcs', minStock: 100, defaultLocationId: 'loc-main', notes: '' },
  { id: 'itm-pk-bottle1l', sku: 'PK-BT1', name: '1 L HDPE bottles', category: 'packaging', unit: 'pcs', minStock: 200, defaultLocationId: 'loc-main', notes: '' },
  { id: 'itm-pk-labels', sku: 'PK-LBL', name: 'Product labels', category: 'packaging', unit: 'pcs', minStock: 300, defaultLocationId: 'loc-main', notes: '' },
  // Finished products — the four core Griincom products (public shop descriptions) + configurable extras
  product({
    id: 'itm-fg-granulated', sku: 'GOF-50', name: 'Granulated Organic Fertilizer', unit: 'kg', minStock: 200, defaultLocationId: 'loc-finished',
    product: {
      description: 'High-yield organic fertilizer that improves soil fertility, water retention, and plant resilience.',
      packSizeLabel: '50 kg bag', image: `${IMG}/Granulated-1024x1024.jpg`, productionType: 'composting', demoPriceKes: 50, status: 'active', isCoreGriincom: true,
    },
  }),
  product({
    id: 'itm-fg-bsfl', sku: 'BSFL-PF', name: 'BSFL Protein Feed', unit: 'kg', minStock: 50, defaultLocationId: 'loc-finished',
    product: {
      description: 'Sustainable, high-protein Black Soldier Fly Larvae feed for poultry, fish, and livestock. Locally produced in Nakuru.',
      packSizeLabel: '1 kg pack', image: `${IMG}/BSFL-1024x1024.jpg`, productionType: 'bsf_bioconversion', demoPriceKes: 300, status: 'active', isCoreGriincom: true,
    },
  }),
  product({
    id: 'itm-fg-foliar', sku: 'OFF-1L', name: 'Organic Foliar Feed', unit: 'L', minStock: 60, defaultLocationId: 'loc-finished',
    product: {
      description: 'Fermented plant nutrient solution that boosts crop yield, strengthens plant immunity, and promotes flowering and fruiting.',
      packSizeLabel: '1 L bottle', image: `${IMG}/Foliar1.jpg`, productionType: 'fermentation', demoPriceKes: 800, status: 'active', isCoreGriincom: true,
    },
  }),
  product({
    id: 'itm-fg-biocure', sku: 'BIO-1L', name: 'Bio-Cure Organic Pesticide', unit: 'L', minStock: 120, defaultLocationId: 'loc-finished',
    product: {
      description: '100% plant-based pesticide that controls aphids, armyworms, whiteflies, cutworms, and more. Safe for soil and people.',
      packSizeLabel: '1 L bottle', image: `${IMG}/Bio-cure-1024x1024.jpeg`, productionType: 'botanical_extraction', demoPriceKes: 600, status: 'active', isCoreGriincom: true,
    },
  }),
  product({
    id: 'itm-fg-frass', sku: 'FRS-50', name: 'BSF Frass Soil Conditioner', unit: 'kg', minStock: 100, defaultLocationId: 'loc-finished',
    product: {
      description: 'Configurable product type: BSF-derived frass recovered from larvae rearing. Description and specification to be confirmed by Griincom.',
      packSizeLabel: '50 kg bag', productionType: 'bsf_bioconversion', demoPriceKes: 25, status: 'active', isCoreGriincom: false,
    },
  }),
  product({
    id: 'itm-fg-compost', sku: 'CMP-50', name: 'Organic Compost', unit: 'kg', minStock: 0, defaultLocationId: 'loc-finished',
    product: {
      description: 'Configurable product type: mature compost sold loose or bagged. Description and specification to be confirmed by Griincom.',
      packSizeLabel: '50 kg bag', productionType: 'composting', demoPriceKes: 15, status: 'active', isCoreGriincom: false,
    },
  }),
]

const PROCESSES: ProductionProcess[] = [
  { id: 'prc-bsf', name: 'BSF bioconversion', productionType: 'bsf_bioconversion', description: 'Black Soldier Fly larvae convert organic waste into larvae (protein feed) and frass.', stages: ['Feedstock preparation', 'Larvae feeding', 'Harvest & separation', 'Drying', 'Packaging', 'Quality inspection', 'Release'] },
  { id: 'prc-compost', name: 'Composting & granulation', productionType: 'composting', description: 'Aerobic composting followed by curing, granulation and drying.', stages: ['Mixing & pre-processing', 'Active composting', 'Curing', 'Granulation & drying', 'Packaging', 'Quality inspection', 'Release'] },
  { id: 'prc-ferment', name: 'Fermentation (foliar feed)', productionType: 'fermentation', description: 'Fermentation of plant material into a liquid nutrient solution.', stages: ['Preparation', 'Fermentation', 'Filtration', 'Bottling', 'Quality inspection', 'Release'] },
  { id: 'prc-botanical', name: 'Botanical extraction', productionType: 'botanical_extraction', description: 'Extraction and formulation of plant-based pest control.', stages: ['Preparation', 'Extraction', 'Filtration & formulation', 'Bottling', 'Quality inspection', 'Release'] },
]

function baseDatabase(now: Date): Database {
  const year = Number(nairobiDateKey(now).slice(0, 4))
  return {
    users: USERS.map((u) => ({ ...u })),
    people: [],
    farmerProfiles: [],
    beneficiaryProfiles: [],
    organisations: [],
    programmes: [
      { id: 'prg-soil', code: 'SHP', name: 'Soil Health Pilot', partner: 'County agriculture office (illustrative)', description: 'Supports smallholder farmers to rebuild soil fertility with organic inputs.', status: 'active', startDate: addDaysKey(nairobiDateKey(now), -120) },
      { id: 'prg-youth', code: 'YBS', name: 'Youth BSF Starter Programme', partner: 'Youth enterprise partner (illustrative)', description: 'Starter inputs and mentoring for youth groups launching BSF and poultry enterprises.', status: 'active', startDate: addDaysKey(nairobiDateKey(now), -90) },
      { id: 'prg-women', code: 'WCF', name: 'Women in Circular Farming', partner: 'Community partner (illustrative)', description: "Training and organic inputs for women's farming groups.", status: 'active', startDate: addDaysKey(nairobiDateKey(now), -150) },
    ],
    fieldNotes: [],
    wasteSources: [],
    collections: [],
    receptions: [],
    items: ITEMS.map((i) => ({ ...i, product: i.product ? { ...i.product } : undefined })),
    locations: LOCATIONS.map((l) => ({ ...l })),
    lots: [],
    movements: [],
    processes: PROCESSES.map((p) => ({ ...p, stages: [...p.stages] })),
    batches: [],
    inspections: [],
    orders: [],
    payments: [],
    distributions: [],
    adjustments: [],
    activity: [],
    notifications: [],
    vehicles: [
      { id: 'veh-truck', registration: 'KDE 412M', description: 'Isuzu NQR truck (3 t)', active: true },
      { id: 'veh-pickup', registration: 'KCZ 908T', description: 'Pickup (1 t)', active: true },
      { id: 'veh-tuktuk', registration: 'KMFB 221L', description: 'Cargo tuk-tuk (market rounds)', active: true },
    ],
    settings: {
      organisationName: 'Griincom Innovate Ltd',
      reserveOnConfirm: true,
      defaultReceivingLocationId: 'loc-receiving',
      lowStockAlerts: true,
      collectionTeams: ['Collection Team A', 'Collection Team B', 'Market Rounds'],
      contaminationGuidance: 'Remove plastics, glass, metal and treated wood before weighing accepted waste.',
      demoMode: true,
    },
    duplicateDismissals: [],
    counters: {
      'GRI-FRM': 123,
      [`GRI-PRD:${year}`]: 40,
      [`GRI-PRD:${year - 1}`]: 40,
    },
    meta: { seededAt: now.toISOString(), seedVersion: SEED_VERSION },
  }
}

export function createSeedDatabase(now: Date = new Date()): Database {
  const db = baseDatabase(now)
  const today = nairobiDateKey(now)
  const nowMs = now.getTime()

  /** ISO time `daysAgo` days before today at a Nairobi wall-clock time, never in the future. */
  const at = (daysAgo: number, time = '09:00') => {
    const iso = nairobiToIso(addDaysKey(today, -daysAgo), time)
    return new Date(iso).getTime() > nowMs - 5 * 60_000 ? new Date(nowMs - 5 * 60_000 - daysAgo).toISOString() : iso
  }
  const day = (daysAgo: number) => addDaysKey(today, -daysAgo)
  const as = (userId: ID, daysAgo: number, time = '09:00'): TxContext => ({ userId, now: at(daysAgo, time) })
  const OPS = 'usr-ops', PROD = 'usr-prod', QC = 'usr-qc', STORES = 'usr-stores', FIELD = 'usr-field', MGMT = 'usr-mgmt'

  // ─── Organisations (business customers & partners) ───────────────────────
  const menengaiGreenhouse = registerOrganisation(db, as(FIELD, 70), {
    name: 'Menengai Greenhouse Farms Ltd', type: 'business', phone: '0722 410 552', location: 'Menengai West, Rongai', county: 'Nakuru', notes: 'Commercial greenhouse grower (demo record).', relationships: ['customer'],
  })
  const lanetAgrovet = registerOrganisation(db, as(FIELD, 40), {
    name: 'Lanet Agrovet Supplies', type: 'business', phone: '0733 218 904', location: 'Lanet, Bahati', county: 'Nakuru', notes: 'Agro-dealer interested in stocking Griincom products (demo record).', relationships: ['customer'],
  })

  // ─── Waste sources ───────────────────────────────────────────────────────
  const src = (daysAgo: number, input: Parameters<typeof createSource>[2]) => createSource(db, as(OPS, daysAgo), input)
  const market = src(130, { name: 'Mwariki Fresh Produce Market', type: 'market', organisationName: '', contactName: 'Joseph Gichuki (market chair)', contactPhone: '0722 118 340', location: 'Mwariki, Nakuru Town West', county: 'Nakuru', wasteItemId: 'itm-rw-fruitveg', arrangement: 'twice_weekly', notes: 'Stallholders separate produce waste into green bins.' })
  const hotel = src(125, { name: 'Lakeview Hotel & Conference Centre', type: 'hotel', organisationName: '', contactName: 'Agnes Mwende (executive housekeeper)', contactPhone: '0733 402 117', location: 'Milimani, Nakuru Town East', county: 'Nakuru', wasteItemId: 'itm-rw-food', arrangement: 'twice_weekly', notes: 'Kitchen waste collected from the back-of-house bay.' })
  const kitchen = src(110, { name: "Mama Njeri's Kitchen", type: 'restaurant', organisationName: '', contactName: 'Njeri Kamau', contactPhone: '0712 908 221', location: 'Nakuru CBD', county: 'Nakuru', wasteItemId: 'itm-rw-food', arrangement: 'weekly', notes: '' })
  const households = src(100, { name: 'Greensteds Estate Households', type: 'household', organisationName: '', contactName: 'Estate association secretary', contactPhone: '0745 300 812', location: 'Greensteds, Nakuru', county: 'Nakuru', wasteItemId: 'itm-rw-fruitveg', arrangement: 'weekly', notes: 'Source-separation incentive pilot (households earn points).' })
  const school = src(95, { name: 'Menengai Hills Academy', type: 'school', organisationName: '', contactName: 'Mr. Wekesa (bursar)', contactPhone: '0722 765 093', location: 'Bahati', county: 'Nakuru', wasteItemId: 'itm-rw-food', arrangement: 'weekly', notes: '' })
  const college = src(90, { name: 'Bondeni Teachers Training Institute', type: 'institution', organisationName: '', contactName: 'Catering manager', contactPhone: '0711 450 662', location: 'Bondeni, Nakuru Town East', county: 'Nakuru', wasteItemId: 'itm-rw-food', arrangement: 'weekly', notes: '' })
  const dairy = src(120, { name: 'Ngata Dairy Farm', type: 'farm', organisationName: '', contactName: 'Kimani Ngugi', contactPhone: '0720 553 718', location: 'Ngata, Rongai', county: 'Nakuru', wasteItemId: 'itm-rw-manure', arrangement: 'fortnightly', notes: 'Manure and crop residues; loads ready on the farm apron.' })
  const juice = src(10, { name: 'Bahati Juice Processors Ltd', type: 'food_processor', organisationName: '', contactName: 'Ruth Moraa (plant supervisor)', contactPhone: '0726 991 304', location: 'Bahati', county: 'Nakuru', wasteItemId: 'itm-rw-processing', arrangement: 'on_call', notes: 'New supplier — fruit pulp and peels after pressing.' })

  // ─── Purchased materials & packaging ─────────────────────────────────────
  const buy = (daysAgo: number, itemId: string, quantity: number, supplier: string, reference: string) =>
    receivePurchase(db, as(STORES, daysAgo, '10:30'), { itemId, quantity, locationId: 'loc-main', supplier, reference, notes: '' })
  const sawdust = buy(52, 'itm-rm-sawdust', 400, 'Njoro Timber Yard (demo)', 'INV-2231')
  const molasses = buy(52, 'itm-rm-molasses', 100, 'Rift Agro Supplies (demo)', 'INV-8810')
  const bags = buy(52, 'itm-pk-bag50', 300, 'Packpro Kenya (demo)', 'INV-5521')
  const bottles = buy(52, 'itm-pk-bottle1l', 600, 'Packpro Kenya (demo)', 'INV-5522')
  const labels = buy(52, 'itm-pk-labels', 1000, 'Nakuru Print House (demo)', 'INV-0912')
  const botanical1 = buy(41, 'itm-rm-botanical', 160, 'Smallholder herb growers (demo)', 'GRN-BOT-01')

  // ─── Collections & receptions ────────────────────────────────────────────
  const vehicleFor = (sourceId: ID) => (sourceId === kitchen.id ? 'veh-tuktuk' : sourceId === school.id || sourceId === households.id ? 'veh-pickup' : 'veh-truck')
  const tare = (vehicleId: string) => (vehicleId === 'veh-truck' ? 2100 : vehicleId === 'veh-pickup' ? 1650 : 420)
  const regOf = (vehicleId: string) => db.vehicles.find((v) => v.id === vehicleId)!.registration

  /** Schedule → collect → receive in one realistic sequence. Returns the raw lot id. */
  const collectAndReceive = (
    daysAgo: number,
    source: { id: ID; wasteItemId: ID },
    net: number,
    rejected: number,
    contamination: 'none' | 'low' | 'moderate' | 'high',
    reason = '',
    wasteItemId = source.wasteItemId,
    team = 'Collection Team A',
  ): ID => {
    const vehicleId = vehicleFor(source.id)
    const c = scheduleCollection(db, as(OPS, daysAgo + 3, '15:00'), {
      sourceId: source.id, plannedDate: day(daysAgo), assignedTo: OPS, team, vehicleId, expectedQtyKg: Math.round(net / 50) * 50 || 50, wasteItemId, notes: '',
    })
    startCollection(db, as(OPS, daysAgo, '07:10'), c.id)
    recordCollection(db, as(OPS, daysAgo, '08:20'), c.id, { actualDate: day(daysAgo), collectedQtyKg: undefined, wasteItemId, team, vehicleId, notes: '', photos: [] })
    const r = receiveWaste(db, as(daysAgo % 2 ? OPS : STORES, daysAgo, '10:05'), {
      collectionId: c.id, sourceId: source.id, wasteItemId, vehicleReg: regOf(vehicleId), grossKg: tare(vehicleId) + net, tareKg: tare(vehicleId),
      acceptedKg: net - rejected, rejectedKg: rejected, contamination, rejectionReason: reason, receivedAt: at(daysAgo, '10:05'), locationId: 'loc-receiving', notes: '',
    })
    return r.lotId!
  }

  const r1 = collectAndReceive(47, market, 740, 40, 'low', 'Plastic bags and twine removed at sorting.')
  const r2 = collectAndReceive(46, hotel, 460, 15, 'low', 'Serviettes and foil removed.')
  const r3 = collectAndReceive(44, dairy, 1250, 0, 'none')

  // B1 — BSF bioconversion (approved)
  const b1 = createBatch(db, as(PROD, 45, '08:00'), {
    processId: 'prc-bsf', primaryItemId: 'itm-fg-bsfl', supervisorId: PROD, startDate: day(45), plannedOutputQty: 150,
    plannedInputs: [{ lotId: r1, quantity: 500 }, { lotId: r2, quantity: 400 }], otherMaterials: 'BSF neonates from in-house colony', notes: '', costEstimateKes: 18500,
  }, { start: true })

  // B2 — composting & granulation (approved), fed in stages
  const b2 = createBatch(db, as(PROD, 43, '08:30'), {
    processId: 'prc-compost', primaryItemId: 'itm-fg-granulated', supervisorId: PROD, startDate: day(43), plannedOutputQty: 650,
    plannedInputs: [{ lotId: r3, quantity: 1250 }, { lotId: r1, quantity: 200 }, { lotId: r2, quantity: 45 }, { lotId: sawdust.id, quantity: 150 }], otherMaterials: '', notes: 'Windrow W-3.', costEstimateKes: 42000,
  }, { start: true })

  const r4 = collectAndReceive(40, market, 680, 70, 'moderate', 'Plastic packaging and glass mixed into two bins.')
  const r5 = collectAndReceive(38, dairy, 800, 20, 'low', 'Wire and twine removed.', 'itm-rw-crop', 'Collection Team B')
  addBatchInput(db, as(PROD, 38, '13:00'), b2.id, { lotId: r5, quantity: 780 })

  // B3 — fermentation for foliar feed (approved)
  const b3 = createBatch(db, as(PROD, 39, '09:00'), {
    processId: 'prc-ferment', primaryItemId: 'itm-fg-foliar', supervisorId: PROD, startDate: day(39), plannedOutputQty: 300,
    plannedInputs: [{ lotId: r4, quantity: 300 }, { lotId: molasses.id, quantity: 30 }], otherMaterials: 'Clean water', notes: 'Fermentation tanks T1–T2.', costEstimateKes: 9800,
  }, { start: true })

  const r6 = collectAndReceive(36, school, 330, 10, 'low', 'Cutlery and wrappers removed.')
  addBatchInput(db, as(PROD, 36, '12:00'), b2.id, { lotId: r6, quantity: 320 })

  // B4 — botanical extraction for Bio-Cure (approved)
  const b4 = createBatch(db, as(PROD, 35, '09:30'), {
    processId: 'prc-botanical', primaryItemId: 'itm-fg-biocure', supervisorId: PROD, startDate: day(35), plannedOutputQty: 150,
    plannedInputs: [{ lotId: botanical1.id, quantity: 160 }], otherMaterials: 'Natural emulsifier', notes: '', costEstimateKes: 15200,
  }, { start: true })

  completeBatch(db, as(PROD, 33, '16:00'), b1.id, {
    outputs: [
      { itemId: 'itm-fg-bsfl', quantity: 135, packaging: '1 kg pack', notes: 'Dried larvae' },
      { itemId: 'itm-fg-frass', quantity: 240, packaging: '50 kg bag', notes: '' },
    ],
    lossesKg: 470, lossNotes: 'Moisture loss during rearing and drying; residue screened out.',
  })
  const qcAll = (daysAgo: number, batchId: ID, decision: 'approved' | 'rejected', reason = '', results = defaultResults(true)) => {
    for (const insp of db.inspections.filter((i) => i.batchId === batchId && i.decision === 'awaiting')) {
      recordInspection(db, as(QC, daysAgo, '11:00'), insp.id, {
        sampleRef: `SMP-${insp.ref.slice(-4)}`, inspectionDate: day(daysAgo), results, notes: decision === 'approved' ? 'Meets internal release checklist (demo values).' : '', attachments: [], decision, reason,
      })
    }
  }
  qcAll(31, b1.id, 'approved')

  const r7 = collectAndReceive(22, market, 820, 30, 'low', 'Plastic bags removed.')
  const r8 = collectAndReceive(21, kitchen, 190, 5, 'low', 'Paper napkins removed.')

  // B3 finishing: bottles & labels used at bottling, then output
  addBatchInput(db, as(PROD, 27, '09:00'), b3.id, { lotId: bottles.id, quantity: 320 })
  addBatchInput(db, as(PROD, 27, '09:05'), b3.id, { lotId: labels.id, quantity: 320 })
  completeBatch(db, as(PROD, 27, '15:00'), b3.id, { outputs: [{ itemId: 'itm-fg-foliar', quantity: 320, packaging: '1 L bottle', notes: '' }], lossesKg: 0, lossNotes: 'Solid residue returned to composting (not weighed).' })
  qcAll(25, b3.id, 'approved')

  addBatchInput(db, as(PROD, 24, '09:00'), b4.id, { lotId: bottles.id, quantity: 150 })
  addBatchInput(db, as(PROD, 24, '09:05'), b4.id, { lotId: labels.id, quantity: 150 })
  completeBatch(db, as(PROD, 24, '15:30'), b4.id, { outputs: [{ itemId: 'itm-fg-biocure', quantity: 150, packaging: '1 L bottle', notes: '' }], lossesKg: 0, lossNotes: '' })
  qcAll(22, b4.id, 'approved')

  // B5 — fermentation (rejected at QC)
  const b5 = createBatch(db, as(PROD, 21, '08:30'), {
    processId: 'prc-ferment', primaryItemId: 'itm-fg-foliar', supervisorId: PROD, startDate: day(21), plannedOutputQty: 120,
    plannedInputs: [{ lotId: r4, quantity: 310 }, { lotId: r7, quantity: 200 }, { lotId: molasses.id, quantity: 20 }], otherMaterials: 'Clean water', notes: 'Tank T3.',
  }, { start: true })

  addBatchInput(db, as(PROD, 20, '10:00'), b2.id, { lotId: bags.id, quantity: 14 })
  completeBatch(db, as(PROD, 20, '16:00'), b2.id, {
    outputs: [{ itemId: 'itm-fg-granulated', quantity: 680, packaging: '50 kg bag', notes: '13 full bags + 30 kg loose' }],
    lossesKg: 1900, lossNotes: 'Moisture and composting losses (estimated from windrow weights).',
  })
  qcAll(19, b2.id, 'approved')

  // People ────────────────────────────────────────────────────────────────
  const reg = (daysAgo: number, p: Partial<PersonInput> & Pick<PersonInput, 'fullName' | 'phone' | 'gender' | 'subcounty' | 'ward' | 'village' | 'roles'>) =>
    registerPerson(db, as(FIELD, daysAgo, '11:30'), {
      email: '', county: 'Nakuru', registrationDate: day(daysAgo), registrationSource: 'Field visit', notes: '', consentGiven: true, ...p,
      farmer: p.farmer ?? (p.roles.includes('farmer') ? emptyFarmer() : undefined),
    })
  const jane = reg(88, {
    fullName: 'Jane Wanjiku', phone: '0712 345 678', gender: 'female', subcounty: 'Gilgil', ward: 'Gilgil', village: 'Kikopey', roles: ['farmer', 'beneficiary'], registrationSource: 'Training session',
    farmer: { farmSizeAcres: 3, crops: ['Maize', 'Vegetables'], livestock: ['Poultry'], interests: ['Organic fertilizer', 'Foliar feeding', 'BSF farming'], farmerGroup: 'Gilgil Organic Growers' },
    beneficiary: { category: 'individual', groupName: '', programmeIds: ['prg-soil'], eligibility: 'eligible' },
    notes: 'Lead farmer for the Gilgil Organic Growers group.',
  })
  reg(80, { fullName: 'Peter Kariuki', phone: '0722 509 113', gender: 'male', subcounty: 'Njoro', ward: 'Mau Narok', village: 'Sinendet', roles: ['farmer'], farmer: { farmSizeAcres: 5, crops: ['Potatoes', 'Peas'], livestock: [], interests: ['Organic fertilizer', 'Soil health'], farmerGroup: '' } })
  const mary = reg(76, {
    fullName: 'Mary Achieng', phone: '0729 664 210', gender: 'female', subcounty: 'Nakuru Town West', ward: 'Kaptembwo', village: 'Kaptembwo', roles: ['beneficiary'], registrationSource: 'Programme enrolment',
    beneficiary: { category: 'womens_group', groupName: 'Kaptembwo Women Farmers Group', groupSize: 24, programmeIds: ['prg-women'], eligibility: 'eligible' }, notes: 'Group chairperson; receives inputs on behalf of members.',
  })
  const joseph = reg(74, { fullName: 'Joseph Kiprono', phone: '0710 873 452', gender: 'male', subcounty: 'Rongai', ward: 'Solai', village: 'Solai Centre', roles: ['farmer'], farmer: { farmSizeAcres: 8, crops: ['Maize', 'Fodder / Napier'], livestock: ['Dairy cattle'], interests: ['Organic fertilizer'], farmerGroup: 'Solai Dairy Farmers SACCO' } })
  reg(70, { fullName: 'Grace Wambui', phone: '0791 220 534', gender: 'female', subcounty: 'Bahati', ward: 'Dundori', village: 'Dundori', roles: ['farmer'], registrationSource: 'Farmer group meeting', farmer: { farmSizeAcres: 2, crops: ['Kales (sukuma wiki)', 'Cabbage'], livestock: ['Poultry'], interests: ['Composting', 'Organic pest control'], farmerGroup: 'Dundori Horticulture Group' } })
  const daniel = reg(66, { fullName: 'Daniel Kipkemboi', phone: '0727 118 906', gender: 'male', subcounty: 'Kuresoi South', ward: 'Keringet', village: 'Keringet', roles: ['farmer'], farmer: { farmSizeAcres: 4, crops: ['Tea', 'Potatoes'], livestock: ['Dairy cattle'], interests: ['Organic fertilizer', 'Organic pest control'], farmerGroup: '' } })
  reg(63, { fullName: 'Esther Nyambura', phone: '0740 332 871', gender: 'female', subcounty: 'Naivasha', ward: 'Maiella', village: 'Maiella', roles: ['farmer'], registrationSource: 'Agricultural show', farmer: { farmSizeAcres: 1.5, crops: ['Tomatoes', 'Capsicum'], livestock: [], interests: ['Foliar feeding', 'Organic pest control'], farmerGroup: '' } })
  const brian = reg(60, {
    fullName: 'Brian Otieno', phone: '0798 451 207', gender: 'male', subcounty: 'Nakuru Town East', ward: 'Flamingo', village: 'Flamingo Estate', roles: ['beneficiary'], registrationSource: 'Programme enrolment',
    beneficiary: { category: 'youth_group', groupName: 'Flamingo Youth Agripreneurs', groupSize: 15, programmeIds: ['prg-youth'], eligibility: 'eligible' },
  })
  const lucy = reg(58, {
    fullName: 'Lucy Chepkoech', phone: '0715 640 228', gender: 'female', subcounty: 'Molo', ward: 'Elburgon', village: 'Elburgon', roles: ['farmer', 'beneficiary'],
    farmer: { farmSizeAcres: 3, crops: ['Peas', 'Potatoes'], livestock: ['Sheep'], interests: ['Soil health'], farmerGroup: '' },
    beneficiary: { category: 'individual', groupName: '', programmeIds: ['prg-soil'], eligibility: 'eligible' },
  })
  reg(55, { fullName: 'John Mwangi', phone: '0723 905 117', gender: 'male', subcounty: 'Subukia', ward: 'Kabazi', village: 'Kabazi', roles: ['farmer'], farmer: { farmSizeAcres: 10, crops: ['Coffee', 'Avocado'], livestock: [], interests: ['Organic fertilizer', 'Market access'], farmerGroup: 'Subukia Coffee Growers' } })
  reg(52, { fullName: 'Faith Njoki', phone: '0702 117 640', gender: 'female', subcounty: 'Gilgil', ward: 'Elementaita', village: 'Kiptangwanyi', roles: ['farmer'], farmer: { farmSizeAcres: 1, crops: ['Vegetables'], livestock: ['Goats'], interests: ['Composting', 'Vertical gardens'], farmerGroup: 'Gilgil Organic Growers' } })
  const kevin = reg(50, { fullName: 'Kevin Omondi', phone: '0757 309 662', gender: 'male', subcounty: 'Naivasha', ward: 'Hells Gate', village: 'Kongoni', roles: ['farmer'], registrationSource: 'Phone enquiry', farmer: { farmSizeAcres: 2, crops: [], livestock: ['Fish', 'Poultry'], interests: ['Animal feed', 'BSF farming'], farmerGroup: '' } })
  reg(47, {
    fullName: 'Rose Jepchirchir', phone: '0718 552 093', gender: 'female', subcounty: 'Njoro', ward: 'Nessuit', village: 'Nessuit', roles: ['farmer', 'beneficiary'],
    farmer: { farmSizeAcres: 2, crops: ['Maize', 'Beans'], livestock: ['Dairy cattle'], interests: ['Composting'], farmerGroup: '' },
    beneficiary: { category: 'individual', groupName: '', programmeIds: ['prg-women'], eligibility: 'pending_review' },
  })
  const paul = reg(45, { fullName: 'Paul Njenga', phone: '0703 884 215', gender: 'male', subcounty: 'Bahati', ward: 'Lanet/Umoja', village: 'Umoja', roles: ['customer'], registrationSource: 'Order desk', notes: 'Kitchen-garden customer; walk-in at the facility.' })
  reg(42, { fullName: 'Ann Mumbi', phone: '0790 226 418', gender: 'female', subcounty: 'Rongai', ward: 'Visoi', village: 'Visoi', roles: ['farmer'], farmer: { farmSizeAcres: 6, crops: ['Wheat', 'Maize'], livestock: [], interests: ['Organic fertilizer', 'Soil health'], farmerGroup: '' } })
  const moses = reg(38, {
    fullName: 'Moses Langat', phone: '0711 762 340', gender: 'male', subcounty: 'Kuresoi North', ward: 'Nyota', village: 'Nyota', roles: ['farmer', 'beneficiary'],
    farmer: { farmSizeAcres: 3, crops: ['Potatoes', 'Maize'], livestock: ['Dairy cattle'], interests: ['Soil health'], farmerGroup: '' },
    beneficiary: { category: 'individual', groupName: '', programmeIds: ['prg-soil'], eligibility: 'eligible' },
  })
  reg(34, {
    fullName: 'Catherine Wairimu', phone: '0726 405 981', gender: 'female', subcounty: 'Nakuru Town West', ward: 'London', village: 'London Estate', roles: ['beneficiary'], registrationSource: 'Partner referral',
    beneficiary: { category: 'institution', groupName: 'London Primary School Garden Club', groupSize: 40, programmeIds: ['prg-soil'], eligibility: 'eligible' }, notes: 'Teacher in charge of the school garden.',
  })
  reg(30, { fullName: 'Stephen Kamau', phone: '0733 908 155', gender: 'male', subcounty: 'Naivasha', ward: 'Maai Mahiu', village: 'Maai Mahiu', roles: ['farmer'], farmer: { farmSizeAcres: 12, crops: ['Onions', 'Tomatoes'], livestock: [], interests: ['Organic pest control', 'Market access'], farmerGroup: '' } })
  reg(26, {
    fullName: 'Mercy Akinyi', phone: '0746 117 302', gender: 'female', subcounty: 'Molo', ward: 'Turi', village: 'Turi', roles: ['farmer', 'beneficiary'],
    farmer: { farmSizeAcres: 0.5, crops: ['Vegetables'], livestock: ['Rabbits'], interests: ['Vertical gardens'], farmerGroup: '' },
    beneficiary: { category: 'household', groupName: '', programmeIds: ['prg-women'], eligibility: 'eligible' },
  })
  reg(20, { fullName: 'Dennis Kibet', phone: '0795 630 774', gender: 'male', subcounty: 'Rongai', ward: 'Menengai West', village: 'Kabarak', roles: ['farmer'], farmer: { farmSizeAcres: 1, crops: [], livestock: ['Poultry'], interests: ['BSF farming', 'Animal feed'], farmerGroup: '' } })
  // A likely duplicate captured at a training day — left for an administrator to review.
  registerPerson(db, as(FIELD, 9, '15:10'), {
    fullName: 'Grace Wambuii', phone: '0768 220 534', email: '', gender: 'female', county: 'Nakuru', subcounty: 'Bahati', ward: 'Dundori', village: 'Dundori', registrationDate: day(9), registrationSource: 'Training session',
    notes: 'Captured from a paper attendance sheet.', consentGiven: true, roles: ['farmer'], farmer: { farmSizeAcres: 2, crops: ['Kales (sukuma wiki)'], livestock: [], interests: ['Composting'], farmerGroup: 'Dundori Horticulture Group' }, confirmedNotDuplicate: true,
  })

  addFieldNote(db, as(FIELD, 8, '14:00'), jane.id, 'Farm visit: maize stand looks stronger on the plot that received granulated fertilizer. Interested in a BSF starter kit for her poultry.')
  addFieldNote(db, as(FIELD, 11, '10:00'), joseph.id, 'Prefers delivery to the Solai collection point on Tuesdays.')
  addFieldNote(db, as(FIELD, 15, '12:00'), mary.id, 'Group has 24 active members; register signed for every distribution.')

  // Orders, payments & distributions ───────────────────────────────────────
  const order = (daysAgo: number, customer: { kind: 'person' | 'organisation'; id: ID }, lines: [string, number][], userId = FIELD) =>
    createOrder(db, as(userId, daysAgo, '09:40'), {
      customer, orderDate: day(daysAgo), deliveryNotes: '',
      lines: lines.map(([itemId, quantity]) => ({ itemId, quantity, unitPriceKes: db.items.find((i) => i.id === itemId)!.product!.demoPriceKes })),
    })
  const pay = (daysAgo: number, orderId: ID, amountKes: number, method: 'mpesa' | 'cash' | 'bank_transfer', status: 'verified' | 'pending' = 'verified') =>
    recordPayment(db, as(STORES, daysAgo, '11:15'), orderId, { amountKes, method, transactionRef: method === 'mpesa' ? mockMpesaRef() : method === 'bank_transfer' ? `BT${Math.floor(100000 + Math.random() * 899999)}` : '', status, notes: 'Simulated payment (demo).' })
  const dispatchAll = (daysAgo: number, orderId: ID, how: string) => {
    const o = db.orders.find((x) => x.id === orderId)!
    dispatchOrder(db, as(STORES, daysAgo, '14:20'), orderId, { lines: o.lines.map((l) => ({ lineId: l.id, quantity: l.quantity })), vehicleOrMethod: how, notes: '' })
  }

  const o1 = order(29, { kind: 'person', id: kevin.id }, [['itm-fg-bsfl', 40]], STORES)
  confirmOrder(db, as(STORES, 29, '09:50'), o1.id)
  pay(29, o1.id, 12000, 'mpesa')
  dispatchAll(28, o1.id, 'Customer pickup')

  const o2 = order(24, { kind: 'organisation', id: menengaiGreenhouse.id }, [['itm-fg-frass', 150], ['itm-fg-foliar', 40]], FIELD)
  confirmOrder(db, as(FIELD, 24, '10:00'), o2.id)
  dispatchAll(23, o2.id, 'KDE 412M delivery')
  pay(22, o2.id, 35750, 'bank_transfer')

  // Granulated stock — part moved to the Main Store for counter sales
  const granLot = db.lots.find((l) => l.itemId === 'itm-fg-granulated' && l.status === 'available')!
  transferStock(db, as(STORES, 18, '08:30'), { lotId: granLot.id, quantity: 200, toLocationId: 'loc-main', notes: 'Counter stock for walk-in customers' })

  const o3 = order(18, { kind: 'person', id: jane.id }, [['itm-fg-granulated', 100], ['itm-fg-foliar', 10]])
  confirmOrder(db, as(FIELD, 18, '10:10'), o3.id)
  pay(18, o3.id, 13000, 'mpesa')
  dispatchAll(17, o3.id, 'KCZ 908T delivery to Gilgil')

  const dist = (daysAgo: number, personId: ID, programmeId: ID, lines: [string, number][], ackMethod: 'signature' | 'group_register' | 'sms_confirmation', receivedBy: string) =>
    recordDistribution(db, as(FIELD, daysAgo, '13:00'), {
      personId, programmeId, date: day(daysAgo), ackMethod, receivedBy, acknowledged: true, notes: 'Programme support — not a sale (demo).',
      lines: lines.map(([itemId, quantity]) => ({ itemId, quantity, lotId: pickLot(itemId) })),
    })
  const pickLot = (itemId: string) =>
    db.lots
      .filter((l) => l.itemId === itemId && l.status === 'available')
      .map((l) => lotView(db, l.id))
      .filter((v) => v.available > 0)
      .sort((a, b) => b.available - a.available)[0].lot.id

  dist(16, jane.id, 'prg-soil', [['itm-fg-granulated', 25]], 'signature', 'Jane Wanjiku')
  dist(16, lucy.id, 'prg-soil', [['itm-fg-granulated', 25]], 'signature', 'Lucy Chepkoech')

  // B5 output → rejected
  completeBatch(db, as(PROD, 15, '15:00'), b5.id, { outputs: [{ itemId: 'itm-fg-foliar', quantity: 90, packaging: 'Bulk tank', notes: 'Odour atypical' }], lossesKg: 0, lossNotes: '' })
  qcAll(13, b5.id, 'rejected', 'pH 5.8 — outside the 3.5–4.5 internal target; fermentation incomplete.', [
    { parameter: 'pH', value: '5.8', target: '3.5–4.5', pass: false },
    { parameter: 'Odour / appearance', value: 'Atypical', target: 'Characteristic', pass: false },
  ])

  const o4 = order(14, { kind: 'person', id: jane.id }, [['itm-fg-biocure', 5]])
  confirmOrder(db, as(FIELD, 14, '09:45'), o4.id)
  pay(14, o4.id, 3000, 'cash')
  dispatchAll(14, o4.id, 'Customer pickup')

  const r9 = collectAndReceive(18, households, 310, 60, 'moderate', 'Mixed plastics in household bins.', 'itm-rw-fruitveg', 'Market Rounds')
  const r10 = collectAndReceive(14, hotel, 510, 10, 'low', 'Foil and serviettes removed.')
  const r11 = collectAndReceive(12, dairy, 1400, 0, 'none', '', 'itm-rw-manure', 'Collection Team B')
  dist(12, mary.id, 'prg-women', [['itm-fg-bsfl', 10], ['itm-fg-biocure', 10]], 'group_register', 'Mary Achieng for 24 members')

  const o5 = order(11, { kind: 'person', id: joseph.id }, [['itm-fg-granulated', 200]])
  confirmOrder(db, as(FIELD, 11, '10:30'), o5.id)
  const r12 = collectAndReceive(10, market, 800, 20, 'low', 'Plastic bags removed.')
  dispatchAll(10, o5.id, 'KDE 412M delivery to Solai')
  pay(10, o5.id, 10000, 'mpesa', 'pending')

  // Stocktake: foliar feed counted short by 2 L — approved by management
  const foliarLot = db.lots.find((l) => l.itemId === 'itm-fg-foliar' && l.status === 'available')!
  const foliarOnHand = lotView(db, foliarLot.id).onHand
  const [adj1] = recordStockCount(db, as(STORES, 10, '16:30'), [{ lotId: foliarLot.id, physicalQty: foliarOnHand - 2, reason: 'Two bottles found leaking during the monthly count.', movementType: 'damage' }])
  decideAdjustment(db, as(MGMT, 9, '09:00'), adj1.id, true, 'Approved — check shelf stacking height.')

  const r13 = collectAndReceive(9, school, 340, 10, 'low', 'Wrappers removed.')
  dist(9, brian.id, 'prg-youth', [['itm-fg-frass', 50]], 'group_register', 'Brian Otieno for Flamingo Youth Agripreneurs')

  // B6 — BSF batch using three lots (awaiting QC) — the "Market A / Hotel B / Institution C" example
  const b6 = createBatch(db, as(PROD, 8, '08:00'), {
    processId: 'prc-bsf', primaryItemId: 'itm-fg-bsfl', supervisorId: PROD, startDate: day(8), plannedOutputQty: 70,
    plannedInputs: [{ lotId: r12, quantity: 400 }, { lotId: r10, quantity: 200 }, { lotId: r13, quantity: 100 }], otherMaterials: 'BSF neonates from in-house colony', notes: 'Rearing bay 2.', costEstimateKes: 14800,
  }, { start: true })

  const o6 = order(7, { kind: 'person', id: daniel.id }, [['itm-fg-granulated', 150], ['itm-fg-biocure', 20]])
  confirmOrder(db, as(FIELD, 7, '11:00'), o6.id)
  {
    const o = db.orders.find((x) => x.id === o6.id)!
    dispatchOrder(db, as(STORES, 6, '10:00'), o6.id, {
      lines: [{ lineId: o.lines[0].id, quantity: 100 }, { lineId: o.lines[1].id, quantity: 20 }], vehicleOrMethod: 'KCZ 908T delivery to Keringet', notes: 'Balance of 50 kg to follow on the next trip.',
    })
  }
  pay(6, o6.id, 10000, 'mpesa')

  const botanical2 = buy(6, 'itm-rm-botanical', 150, 'Smallholder herb growers (demo)', 'GRN-BOT-02')
  dist(6, jane.id, 'prg-soil', [['itm-fg-foliar', 5]], 'sms_confirmation', 'Jane Wanjiku')

  collectAndReceive(5, hotel, 600, 40, 'moderate', 'Plastic cutlery and cling film throughout two bins.')
  const o8 = order(5, { kind: 'person', id: paul.id }, [['itm-fg-foliar', 5]], STORES)
  confirmOrder(db, as(STORES, 5, '12:00'), o8.id)

  // B7 — composting (in progress)
  const b7 = createBatch(db, as(PROD, 4, '08:00'), {
    processId: 'prc-compost', primaryItemId: 'itm-fg-granulated', supervisorId: PROD, startDate: day(4), plannedOutputQty: 500,
    plannedInputs: [{ lotId: r11, quantity: 900 }, { lotId: r7, quantity: 300 }, { lotId: r8, quantity: 185 }, { lotId: r10, quantity: 300 }, { lotId: r9, quantity: 250 }, { lotId: sawdust.id, quantity: 100 }],
    otherMaterials: '', notes: 'Windrow W-4.', costEstimateKes: 38000,
  }, { start: true })
  toggleStage(db, as(PROD, 3, '16:00'), b7.id, 0, 'Mixed and moistened.')
  toggleStage(db, as(PROD, 1, '16:00'), b7.id, 1)
  cancelOrder(db, as(STORES, 4, '09:00'), o8.id, 'Customer postponed purchase to next season.')

  dist(3, moses.id, 'prg-soil', [['itm-fg-granulated', 25]], 'signature', 'Moses Langat')
  const o7 = order(3, { kind: 'person', id: jane.id }, [['itm-fg-granulated', 50]])
  confirmOrder(db, as(FIELD, 3, '10:00'), o7.id)

  const r15 = collectAndReceive(2, market, 750, 15, 'low', 'Plastic bags removed.')
  // Direct drop-off (no scheduled collection) — mostly rejected
  receiveWaste(db, as(STORES, 1, '09:15'), {
    sourceId: households.id, wasteItemId: 'itm-rw-fruitveg', vehicleReg: 'Walk-in handcart', grossKg: 250, tareKg: 0, acceptedKg: 120, rejectedKg: 130, contamination: 'high',
    rejectionReason: 'Bins heavily mixed with plastics, nappies and glass.', receivedAt: at(1, '09:15'), locationId: 'loc-receiving', notes: 'Direct delivery by the estate caretaker.',
  })
  transferStock(db, as(STORES, 1, '11:00'), { lotId: r15, quantity: 300, toLocationId: 'loc-production', notes: 'Staged for the next BSF batch' })

  completeBatch(db, as(PROD, 1, '16:30'), b6.id, {
    outputs: [
      { itemId: 'itm-fg-bsfl', quantity: 60, packaging: '1 kg pack', notes: '' },
      { itemId: 'itm-fg-frass', quantity: 180, packaging: '50 kg bag', notes: '' },
    ],
    lossesKg: 410, lossNotes: 'Moisture loss during rearing and drying.',
  })

  order(1, { kind: 'organisation', id: lanetAgrovet.id }, [['itm-fg-bsfl', 30], ['itm-fg-biocure', 30]])

  // Write-off request for the rejected foliar batch — waiting for management approval
  const rejectedLot = db.lots.find((l) => l.itemId === 'itm-fg-foliar' && l.status === 'rejected')!
  requestWriteOff(db, as(STORES, 1, '15:00'), { lotId: rejectedLot.id, quantity: 90, type: 'damage', reason: 'Failed quality inspection — return to composting for disposal.' })

  // Today: two loads collected and waiting to be received; others planned
  const today1 = scheduleCollection(db, as(OPS, 2, '15:00'), { sourceId: dairy.id, plannedDate: day(0), assignedTo: OPS, team: 'Collection Team B', vehicleId: 'veh-truck', expectedQtyKg: 1200, wasteItemId: 'itm-rw-manure', notes: '' })
  startCollection(db, as(OPS, 0, '06:40'), today1.id)
  recordCollection(db, as(OPS, 0, '07:30'), today1.id, { actualDate: day(0), collectedQtyKg: 1150, wasteItemId: 'itm-rw-manure', team: 'Collection Team B', vehicleId: 'veh-truck', notes: 'Load covered with tarpaulin.', photos: [] })
  const today2 = scheduleCollection(db, as(OPS, 3, '15:00'), { sourceId: market.id, plannedDate: day(0), assignedTo: OPS, team: 'Market Rounds', vehicleId: 'veh-tuktuk', expectedQtyKg: 300, wasteItemId: 'itm-rw-fruitveg', notes: 'Evening pickup from the green bins.' })
  startCollection(db, as(OPS, 0, '06:00'), today2.id)
  recordCollection(db, as(OPS, 0, '06:50'), today2.id, { actualDate: day(0), collectedQtyKg: 280, wasteItemId: 'itm-rw-fruitveg', team: 'Market Rounds', vehicleId: 'veh-tuktuk', notes: '', photos: [] })
  const today3 = scheduleCollection(db, as(OPS, 2, '16:00'), { sourceId: hotel.id, plannedDate: day(0), assignedTo: OPS, team: 'Collection Team A', vehicleId: 'veh-pickup', expectedQtyKg: 450, wasteItemId: 'itm-rw-food', notes: '' })
  startCollection(db, as(OPS, 0, '07:00'), today3.id)
  scheduleCollection(db, as(OPS, 1, '16:00'), { sourceId: kitchen.id, plannedDate: day(-1), assignedTo: OPS, team: 'Market Rounds', vehicleId: 'veh-tuktuk', expectedQtyKg: 180, wasteItemId: 'itm-rw-food', notes: '' })
  scheduleCollection(db, as(OPS, 1, '16:10'), { sourceId: school.id, plannedDate: day(-2), team: 'Collection Team A', expectedQtyKg: 320, wasteItemId: 'itm-rw-food', notes: '' })
  scheduleCollection(db, as(OPS, 1, '16:20'), { sourceId: juice.id, plannedDate: day(-3), team: 'Collection Team B', expectedQtyKg: 600, wasteItemId: 'itm-rw-processing', notes: 'First collection from a new supplier — check separation.' })
  scheduleCollection(db, as(OPS, 0, '06:30'), { sourceId: market.id, plannedDate: day(-5), team: 'Market Rounds', vehicleId: 'veh-tuktuk', expectedQtyKg: 300, wasteItemId: 'itm-rw-fruitveg', notes: '' })
  const cancelled = scheduleCollection(db, as(OPS, 9, '15:00'), { sourceId: college.id, plannedDate: day(7), assignedTo: OPS, team: 'Collection Team A', vehicleId: 'veh-pickup', expectedQtyKg: 300, wasteItemId: 'itm-rw-food', notes: '' })
  cancelCollection(db, as(OPS, 8, '08:00'), cancelled.id, 'Institution closed for mid-term break.')
  setSourceStatus(db, as(OPS, 8, '08:05'), college.id, 'inactive')

  // B8 — draft for Bio-Cure (stock is below minimum)
  createBatch(db, as(PROD, 0, '07:45'), {
    processId: 'prc-botanical', primaryItemId: 'itm-fg-biocure', supervisorId: PROD, startDate: day(-1), plannedOutputQty: 120,
    plannedInputs: [{ lotId: botanical2.id, quantity: 140 }], otherMaterials: 'Natural emulsifier', notes: 'Planned because Bio-Cure is below its minimum stock level.',
  })

  // Keep records in time order (some history above is replayed out of sequence).
  db.movements.sort((a, b) => a.at.localeCompare(b.at))
  db.activity.sort((a, b) => b.at.localeCompare(a.at))
  db.notifications.sort((a, b) => b.at.localeCompare(a.at))

  // Older notifications are already read; keep only the most recent unread.
  const cutoff = at(3, '00:00')
  for (const n of db.notifications) if (n.at < cutoff) n.read = true

  return db
}

function defaultResults(pass: boolean) {
  return [
    { parameter: 'Moisture content', value: pass ? 'Within range' : 'Out of range', target: 'Internal spec', pass },
    { parameter: 'Visual / foreign matter', value: pass ? 'Clean' : 'Contaminated', target: 'None visible', pass },
    { parameter: 'Packaging & labelling', value: 'Correct', target: 'Correct', pass: true },
  ]
}
