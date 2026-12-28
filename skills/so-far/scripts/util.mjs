// Small helpers with no opinion about stories or tickets.
export const groupBy = (items, keyFn) => {
  const out = Object.create(null)
  for (const item of items) {
    const k = String(keyFn(item))
    ;(out[k] ??= []).push(item)
  }
  return out
}
export const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
