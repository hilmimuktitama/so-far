// Small helpers with no opinion about stories or tickets.
export const groupBy = (items, keyFn) => {
  const out = Object.create(null)
  for (const item of items) {
    const k = String(keyFn(item))
    ;(out[k] ??= []).push(item)
  }
  return out
}
export const escHtml = s => String(s ?? '').replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])
export const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
