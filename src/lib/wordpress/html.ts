import {createHash} from 'node:crypto'
import {parse, type HTMLElement} from 'node-html-parser'

/** Pure helpers for turning WordPress posts into Sanity article content (no server imports, so they can be unit tested). */
export type Section = {_key: string; type: 'paragraph' | 'heading' | 'pullquote' | 'divider'; text?: string}
const key = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 12)

const ENTITIES: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”'}
export function decode(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
}
export const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

const INLINE = new Set(['span', 'strong', 'b', 'em', 'i', 'a', 'u', 'small', 'sup', 'sub', 'mark', 'code', 'abbr', 'time', 'br', 'font', 'label'])
const SKIP = new Set(['script', 'style', 'noscript', 'iframe', 'form', 'figure', 'img', 'svg', 'button', 'input', 'select', 'textarea', 'video', 'audio', 'picture'])
const isInline = (e: HTMLElement): boolean =>
  INLINE.has(e.tagName?.toLowerCase()) && e.childNodes.every((c) => c.nodeType !== 1 || isInline(c as HTMLElement))
// Page-builder buttons are links styled as buttons; their text is not part of the article.
const isButton = (e: HTMLElement) => e.tagName?.toLowerCase() === 'a' && /button|btn/i.test(e.getAttribute('class') || '')

/** Turn WordPress post HTML into the article sections used in Sanity. */
export function htmlToSections(html: string): Section[] {
  const out: Array<Omit<Section, '_key'>> = []
  const push = (type: Section['type'], raw: string) => {
    const t = clean(raw)
    if (t) out.push({type, text: t})
  }
  const walk = (el: HTMLElement) => {
    // Text and inline tags next to each other belong to one paragraph
    // (page builders wrap numbers in spans: "The first <span>2</span> weeks").
    let buffer = ''
    const flush = () => { push('paragraph', buffer); buffer = '' }
    for (const node of el.childNodes) {
      if (node.nodeType !== 1) { buffer += node.rawText || ''; continue }
      const e = node as HTMLElement
      const tag = e.tagName?.toLowerCase()
      if (isButton(e)) continue
      if (isInline(e)) { buffer += tag === 'br' ? ' ' : e.innerHTML; continue }
      flush()
      if (SKIP.has(tag)) continue
      if (/^h[1-6]$/.test(tag)) { push('heading', e.innerHTML); continue }
      if (tag === 'p') { push('paragraph', e.innerHTML); continue }
      if (tag === 'blockquote') { push('pullquote', e.innerHTML); continue }
      if (tag === 'hr') { out.push({type: 'divider'}); continue }
      if (tag === 'ul' || tag === 'ol') {
        const items = e.querySelectorAll('li').map((li) => clean(li.innerHTML)).filter(Boolean)
        if (items.length) out.push({type: 'paragraph', text: items.map((t, i) => (tag === 'ol' ? `${i + 1}. ` : '• ') + t).join('\n')})
        continue
      }
      if (tag === 'table') {
        const rows = e.querySelectorAll('tr').map((tr) => tr.querySelectorAll('th,td').map((c) => clean(c.innerHTML)).join(' | ')).filter(Boolean)
        if (rows.length) out.push({type: 'paragraph', text: rows.join('\n')})
        continue
      }
      walk(e) // div, section, span wrappers from page builders
    }
    flush()
  }
  walk(parse(html))
  // Drop text that page builders print twice in a row, and dividers at the ends.
  const sections = out.filter((s, i) => !(s.text && out[i - 1]?.text === s.text))
  // Short numbered lines ("1. Get your home valued") and short questions followed by an answer
  // are sub-headings in the original design - mark them as headings for readers and Google.
  sections.forEach((s, i) => {
    const next = sections[i + 1]
    if (s.type !== 'paragraph' || !s.text || s.text.includes('\n') || !next?.text || next.text.length < 60) return
    if ((/^\d{1,2}[.)]\s+\S/.test(s.text) && s.text.length < 80 && !/[.:]$/.test(s.text)) || (/\?$/.test(s.text) && s.text.length < 110)) s.type = 'heading'
  })
  while (sections[0]?.type === 'divider') sections.shift()
  while (sections.at(-1)?.type === 'divider') sections.pop()
  return sections.map((s, i) => ({_key: key(`${i}${s.type}${s.text || ''}`), ...s}))
}

export const CATEGORIES = ['Market Insights', 'Selling Guide', 'Buying Guide', 'Renting & Investing', 'Lifestyle', 'Design'] as const
export function mapCategory(names: string[]): (typeof CATEGORIES)[number] {
  const all = names.join(' ').toLowerCase()
  if (/market (update|insight)|rba|interest rate|rate rise|budget|price rules|sales rules/.test(all)) return 'Market Insights'
  if (/rent|landlord|tenant|investor|investment|property management/.test(all)) return 'Renting & Investing'
  if (/sell|vendor|listing|campaign|worth|apprais|inspection ready|pre-listing|overpric/.test(all)) return 'Selling Guide'
  if (/buy|first home|loan|mortgage|building/.test(all)) return 'Buying Guide'
  if (/design|interior|styl|renovat/.test(all)) return 'Design'
  if (/lifestyle|suburb|street|famil|community|school|cafe|espresso|easter|moving/.test(all)) return 'Lifestyle'
  return 'Market Insights'
}
export const COLOURS: Record<string, string> = {'Market Insights': '#6b3a52', 'Selling Guide': '#7a4a2e', 'Buying Guide': '#2f5d50', 'Renting & Investing': '#4a5a2e', Lifestyle: '#8a5a2b', Design: '#3d4a6b'}


/** WordPress gave some posts addresses like "blog-13". Make a readable one from the title instead. */
export function niceSlug(slug: string, title: string) {
  if (!/^(blog|post)-?\d*$/i.test(slug)) return slug
  return title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 9).join('-')
}

// Page-builder leftovers that are not part of the article.
const JUNK = /^((get|book)( your| a| an)?( free)?( property)? (appraisal|valuation)|contact us( today)?|learn more|find out more|enquire now|call us( now)?|share( this)?( post| article)?:?|facebook|twitter|linkedin|pinterest|email|print|read more|previous( post)?|next( post)?|tags?:.*|categor(y|ies):.*|posted (in|by|on).*|leave a (reply|comment)|related posts?)$/i

/** Remove junk lines and a heading that only repeats the article title (the page already shows it). */
export function tidySections<T extends {type: string; text?: string}>(sections: T[], title: string): T[] {
  const norm = (s = '') => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')
  const t = norm(title)
  return sections.filter((s, i) => {
    if (s.text && JUNK.test(s.text.trim())) return false
    // The page already shows the title, so drop the hero copy of it at the top.
    if (i < 4 && s.text && t.length > 8 && (norm(s.text) === t || norm(s.text).startsWith(t))) return false
    return true
  })
}

/** "Post title - Canvas Real Estate" -> "Post title" (the site adds its own brand). */
export const stripBrand = (t: string) => t.replace(/\s*[-|–—]\s*Canvas Real Estate\s*$/i, '').trim()
