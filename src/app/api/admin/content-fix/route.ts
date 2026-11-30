/**
 * GET /api/admin/content-fix?key=SYNC_SECRET          preview (nothing changes)
 * GET /api/admin/content-fix?key=SYNC_SECRET&apply=1  make the changes
 *
 * One-off content clean-up in Sanity:
 * - Text typed in ALL CAPITALS becomes normal writing (every document type shown on the website).
 * - Removes the "5.0 Google rating" claim (the real Google rating is lower).
 * - Adds Google-friendly SEO titles to main pages that have none (never overwrites one already set).
 * Safe to run again: it only changes what still needs changing.
 */
import {revalidateTag} from 'next/cache'
import {mutate, query, sanityConfig} from '@/lib/agentbox/sanity-write'
import {CMS_TAG} from '@/lib/cms/config'
import {secretFrom, secretMatches} from '@/lib/security'
import {fixCaps, isAllCaps} from '@/lib/text-case'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

type Doc = Record<string, unknown> & {_id: string; _type: string; _rev: string}

const TYPES = ['page', 'siteSettings', 'suburb', 'landingPage', 'agent', 'review', 'journalArticle', 'listing', 'rental']
// Fields that hold codes, links or contact details, never display text.
const SKIP = new Set(['slug', 'current', 'url', 'href', 'link', 'email', 'phone', 'canonicalUrl', 'ctaHref', 'key', 'feedUniqueId', 'feedKind', 'feedStatus', 'feedModTime', 'legacyUrl', 'gtmId', 'schemaType', 'twitterCard', 'categoryColor', 'status', 'type', 'style', 'variant', 'icon', 'abn', 'licenceNumber', 'postcode', 'state'])

const SEO_TITLES: Record<string, string> = {
  home: 'Real Estate Agents Geelong | Canvas Real Estate',
  rent: 'Rental Properties Geelong | Canvas Real Estate',
  journal: 'Geelong Property Market News & Advice | Canvas Real Estate',
  contact: 'Contact Us & Free Property Appraisal | Canvas Real Estate',
  about: 'About Canvas Real Estate | Independent Geelong Agents',
}

const SEO_DESCRIPTIONS: Record<string, string> = {
  home: 'Canvas Real Estate is an independent real estate agency in Geelong. Sell, buy or rent in Armstrong Creek, Lara, Leopold and greater Geelong. Free appraisals.',
  rent: 'Rental properties in Geelong and surrounds, managed by Canvas Real Estate. See homes for rent, book an inspection and apply online.',
  journal: 'Geelong property market updates, selling tips and buying guides from Canvas Real Estate, your local independent real estate agents.',
  contact: 'Contact Canvas Real Estate in Geelong. Call 0469 131 347 or send an enquiry for a free, no-obligation property appraisal.',
  about: 'Meet Canvas Real Estate, an independent Geelong agency led by Pooja Patel and Chandra Bhatt. Honest advice and deep local knowledge.',
}
// The original placeholder titles/descriptions. Only these are replaced; anything an editor wrote is kept.
const OLD_TITLE = /^((Home|Rent|Journal|Contact|About) \| Canvas Real Estate|Canvas Real Estate Geelong)$/
const OLD_DESCRIPTION = [
  'Canvas Real Estate combines deep local expertise with a genuinely personal approach',
  'Quality homes available across Geelong and surrounds',
  'Perspectives on property, place, and the art of living well',
  "Whether you're ready to sell, searching for your perfect home",
  'Committed to delivering exceptional property outcomes',
]

// Real Google reviews (exact wording from the Google Business Profile). Created once; editors can change them in Studio.
const GOOGLE_REVIEWS = [
  {_id: 'review-google-monson-c', authorName: 'Monson C.', suburb: 'Charlemont', service: 'Renting', rating: 5, text: 'We really appreciate all the support and help from Pooja and the team at Canvas Real Estate throughout our rental process. The communication was always friendly, professional, and very quick, which made everything smooth and stress-free for our family. Pooja was very helpful, approachable, and supportive at every step, and the whole process was handled efficiently and fast. Thank you again for making our move much easier'},
  {_id: 'review-google-shishtika-k', authorName: 'Shishtika K.', suburb: 'Lara', service: 'Property management', rating: 5, text: 'i had the privilege to work with canvas reality. they had put up my rental property up very quickly in Geelong. Pooja was a very great help.'},
]

const FAKE_RATING = /5(\.0)?\s*(★|stars?)?\s*google\s*rating/i

/** Returns a cleaned copy of a value and records what changed. */
function clean(value: unknown, path: string, changes: string[], parentKey = ''): unknown {
  if (typeof value === 'string') {
    if (SKIP.has(parentKey) || !isAllCaps(value)) return value
    const fixed = fixCaps(value)
    if (fixed !== value) changes.push(`${path}: "${value.slice(0, 80)}" -> "${fixed.slice(0, 80)}"`)
    return fixed
  }
  if (Array.isArray(value)) {
    const out = value
      .filter((v, i) => {
        if (typeof v === 'string' && FAKE_RATING.test(v)) {
          changes.push(`${path}[${i}]: removed "${v}"`)
          return false
        }
        return true
      })
      .map((v, i) => clean(v, `${path}[${i}]`, changes, parentKey))
    return out
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    if (obj._type === 'reference' || obj._type === 'image' || obj._type === 'file' || obj._type === 'slug') return value
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) out[k] = k.startsWith('_') || SKIP.has(k) ? v : clean(v, path ? `${path}.${k}` : k, changes, k)
    return out
  }
  return value
}

export async function GET(req: Request) {
  if (!secretMatches(secretFrom(req, 'key'), [process.env.SYNC_SECRET])) return new Response('Unauthorised', {status: 401})
  const apply = new URL(req.url).searchParams.get('apply') === '1'
  const c = sanityConfig()
  const docs = await query<Doc[]>(c, `*[_type in $types && !(_id match "lead.*")]`, {types: TYPES})

  const report: string[] = []
  const mutations: unknown[] = []
  for (const doc of docs) {
    const changes: string[] = []
    const set: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(doc)) {
      if (k.startsWith('_') || SKIP.has(k)) continue
      const before = changes.length
      const fixed = clean(v, k, changes, k)
      if (changes.length > before) set[k] = fixed
    }
    // SEO titles for the main pages (only when empty, so editors' own titles are kept).
    const slug = (doc.slug as {current?: string} | undefined)?.current
    const seo = (set.seo ?? doc.seo ?? {}) as Record<string, unknown>
    if (doc._type === 'page' && slug && SEO_TITLES[slug]) {
      const next: Record<string, unknown> = {_type: 'seo', ...seo}
      if (!seo.title || OLD_TITLE.test(String(seo.title))) {
        next.title = SEO_TITLES[slug]
        changes.push(`seo.title: "${seo.title || ''}" -> "${SEO_TITLES[slug]}"`)
      }
      const d = String(seo.description || '')
      if (!d || OLD_DESCRIPTION.some((o) => d.startsWith(o))) {
        next.description = SEO_DESCRIPTIONS[slug]
        changes.push(`seo.description -> "${SEO_DESCRIPTIONS[slug]}"`)
      }
      if (next.title !== seo.title || next.description !== seo.description) set.seo = next
    }
    if (!changes.length) continue
    const label = `${doc._type} ${String(doc.title || doc.name || doc.address || slug || doc._id)}${doc._id.startsWith('drafts.') ? ' (draft)' : ''}`
    report.push(`<h3>${esc(label)}</h3><ul>${changes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`)
    mutations.push({patch: {id: doc._id, ifRevisionID: doc._rev, set}})
  }

  const haveReviews = new Set((await query<string[]>(c, `*[_id in $ids]._id`, {ids: GOOGLE_REVIEWS.map((r) => r._id)})) || [])
  const missing = GOOGLE_REVIEWS.filter((r) => !haveReviews.has(r._id))
  if (missing.length) {
    report.push(`<h3>Google reviews</h3><ul>${missing.map((r) => `<li>add review by ${esc(r.authorName)} (${r.rating} stars)</li>`).join('')}</ul>`)
    for (const r of missing) mutations.push({createIfNotExists: {...r, _type: 'review', source: 'Google', featured: true}})
  }

  // Leads must never sit in a public dataset: remove the website-check test lead.
  const testLeads = await query<string[]>(c, `*[_type == "lead" && tracking.source == "test / qa"]._id`)
  if (testLeads?.length) {
    report.push(`<h3>Test leads</h3><ul><li>delete ${testLeads.length} test lead(s)</li></ul>`)
    for (const id of testLeads) mutations.push({delete: {id}})
  }

  if (apply && mutations.length) {
    for (let i = 0; i < mutations.length; i += 50) await mutate(c, mutations.slice(i, i + 50))
    revalidateTag(CMS_TAG, {expire: 0})
  }
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Content fix</title>
<body style="font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 16px;line-height:1.5">
<h2>${apply ? `Done - ${mutations.length} documents updated` : `Preview - ${mutations.length} documents would change (nothing changed yet)`}</h2>
${report.join('') || '<p>Nothing to fix.</p>'}</body>`,
    {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}},
  )
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]!)
