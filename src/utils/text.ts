/** Normalise Kenyan phone numbers to 07XXXXXXXX / 01XXXXXXXX for matching. */
export function normalisePhone(raw: string): string {
  const digits = (raw || '').replace(/[^\d+]/g, '')
  let d = digits.replace(/^\+/, '')
  if (d.startsWith('254')) d = '0' + d.slice(3)
  if (/^[71]\d{8}$/.test(d)) d = '0' + d
  return d
}

export function isValidKenyanPhone(raw: string): boolean {
  return /^0[17]\d{8}$/.test(normalisePhone(raw))
}

export function fmtPhone(phone: string): string {
  const p = normalisePhone(phone)
  if (/^0\d{9}$/.test(p)) return `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}`
  return phone
}

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z\s'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1))
      last = tmp
    }
  }
  return prev[b.length]
}

/** 0..1 similarity of two person names, tolerant of order and small typos. */
export function nameSimilarity(a: string, b: string): number {
  const ta = normaliseName(a).split(' ').filter(Boolean)
  const tb = normaliseName(b).split(' ').filter(Boolean)
  if (!ta.length || !tb.length) return 0
  let matched = 0
  const used = new Set<number>()
  for (const t of ta) {
    let best = -1
    let bestScore = 0
    tb.forEach((u, idx) => {
      if (used.has(idx)) return
      const dist = levenshtein(t, u)
      const score = 1 - dist / Math.max(t.length, u.length)
      if (score > bestScore) {
        bestScore = score
        best = idx
      }
    })
    if (best >= 0 && bestScore >= 0.8) {
      used.add(best)
      matched += bestScore
    }
  }
  return matched / Math.max(ta.length, tb.length)
}

export function matchesQuery(query: string, ...fields: (string | undefined | null)[]): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const qDigits = q.replace(/\D/g, '')
  return fields.some((f) => {
    if (!f) return false
    const v = f.toLowerCase()
    if (v.includes(q)) return true
    if (qDigits.length >= 4 && v.replace(/\D/g, '').includes(normalisePhone(qDigits).replace(/^0/, ''))) return true
    return false
  })
}
