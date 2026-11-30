/**
 * Turns text typed in ALL CAPITALS into normal writing, keeping place names and short forms.
 * Text that already has lower-case letters is never changed.
 */
const KEEP_UPPER = new Set(['SOI', 'GST', 'RBA', 'CGT', 'VIC', 'NSW', 'QLD', 'AU', 'USA', 'UK', 'CBD', 'FAQ', 'SEO', 'AEO', 'GEO', 'ABN', 'ACN', 'PDF', 'TV', 'EV', 'NBN', 'AC', 'BBQ', 'LED', 'HD', 'II', 'III', 'IV', 'OFI', 'REIV', 'REA', 'AI', 'CEO', 'ID', 'DIY', 'WC'])
const PROPER = ['Geelong', 'Victoria', 'Melbourne', 'Canvas', 'Real Estate', 'Armstrong Creek', 'Charlemont', 'Lara', 'Leopold', 'Belmont', 'Grovedale', 'Waurn Ponds', 'Highton', 'Newtown', 'Torquay', 'Ocean Grove', 'Bellarine', 'Surf Coast', 'Mount Duneed', 'Corio', 'Norlane', 'Lovely Banks', 'Bell Park', 'Hamlyn Heights', 'Google', 'Agentbox', 'Australia', 'Australian', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Pooja', 'Patel', 'Chandra', 'Bhatt']
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'from', 'into', 'per', 'vs'])

/** True when the text is written in capitals (at least 4 letters, no lower-case letters). */
export function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '')
  if (letters.length < 4 || /[a-z]/.test(text)) return false
  // A single short form on its own (e.g. "SOI") is fine.
  return !(text.trim().split(/\s+/).length === 1 && KEEP_UPPER.has(text.trim().replace(/[^A-Z]/g, '')))
}

const fixWord = (w: string, first: boolean, title: boolean) => {
  const core = w.replace(/[^A-Za-z]/g, '')
  if (KEEP_UPPER.has(core)) return w
  const lower = w.toLowerCase()
  if (!title && !first) return lower
  if (title && !first && SMALL.has(core.toLowerCase())) return lower
  return lower.replace(/[a-z]/, (c) => c.toUpperCase())
}

/**
 * Short labels (up to 6 words) become Title Case: "GEELONG'S TRUSTED AGENCY" -> "Geelong's Trusted Agency".
 * Longer text becomes a normal sentence, with known names kept capitalised.
 */
export function fixCaps(text: string): string {
  if (!isAllCaps(text)) return text
  const words = text.split(/(\s+)/)
  const title = text.trim().split(/\s+/).length <= 6
  let first = true
  const lastWord = words.length - 1 - [...words].reverse().findIndex((w) => !/^\s+$/.test(w))
  let out = words
    .map((w, i) => {
      if (/^\s+$/.test(w)) return w
      const r = fixWord(w, first || (title && i === lastWord), title)
      first = /[.!?:]$/.test(w)
      return r
    })
    .join('')
  for (const name of PROPER) out = out.replace(new RegExp(`\\b${name}\\b`, 'gi'), name)
  return out
}
