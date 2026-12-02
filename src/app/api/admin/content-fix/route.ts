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
import {mutate, query, sanityConfig, uploadFromUrl} from '@/lib/agentbox/sanity-write'
import {CMS_TAG} from '@/lib/cms/config'
import {secretFrom, secretMatches} from '@/lib/security'
import {fixCaps, isAllCaps} from '@/lib/text-case'
import {PAGE_DEFAULTS, SITE_DEFAULTS} from '@/lib/cms/page-defaults'
import {LABEL_GROUPS, labelField} from '@/lib/cms/labels'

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

// What the About page shows today, so every word and photo appears in Studio and can be edited there.
const ABOUT_PANELS = [
  {key: 'pooja', number: '01', flip: false, photo: '/images/agent-pooja-new.jpg', bio: [
    'Pooja Patel is part of a new wave of real estate professionals: dynamic, community-minded, and deeply invested in the region she serves. As Director of Canvas Real Estate, Pooja brings a fresh, client-focused approach to the Geelong property market.',
    'Her business is proudly local and independent, built on strong relationships, clear communication, and tailored marketing strategies. With a background spanning IT and real estate, Pooja blends modern technology with genuine industry insight to deliver standout results.',
    'Having moved to Australia as a teenager and grown up in Geelong, Pooja has a deep, personal connection to the community she serves every day. That connection shows in every result she achieves.',
  ]},
  {key: 'chandra', number: '02', flip: true, photo: '/images/agent-chandra-new.jpg', bio: [
    'Chandrakant (Chandra) Bhatt blends over a decade of industry experience with deep practical knowledge of home building and design, offering clients clear, grounded advice at every stage of their property journey.',
    'As Director of Canvas Real Estate, Chandra brings a background in residential construction, design functionality, and client service, giving him a unique edge in guiding buyers and sellers with confidence, care, and exceptional insight.',
    'With a strong history as a Senior New Home Sales Consultant, Chandra has guided hundreds of clients through complex decisions. That expertise gives every Canvas client an unparalleled advantage in Geelong\'s market.',
  ]},
]
const ABOUT_TEXT: Record<string, string> = {
  'aboutContent.manifestoEyebrow': 'Our Belief',
  'aboutContent.manifesto': 'We believe real estate is not simply about property. It is about the lives, the memories, and the futures taking shape within those walls.',
  'aboutContent.manifestoCaption': 'canvas real estate · geelong · independent since 2015',
  'aboutContent.manifestoHint': 'Move your cursor to illuminate',
  'aboutContent.galleryEyebrow': 'Our Space',
  'aboutContent.galleryHeading': 'Where we work',
  'aboutContent.galleryIntro': 'Our Geelong studio is where strategy meets creativity, a space built for the focused work of helping people achieve extraordinary outcomes.',
  'aboutContent.cta.eyebrow': 'Begin Your Journey',
  'aboutContent.cta.heading': "Let's write your Geelong story.",
  'aboutContent.cta.body': 'Book a no-obligation consultation and discover how Canvas Real Estate can deliver exceptional results for your property journey.',
  'aboutContent.cta.label': 'Book Consultation',
  'aboutContent.cta.href': '/contact',
}
const OFFICE = [['/images/office-1.jpg', 'Canvas office'], ['/images/office-2.jpg', 'Canvas team'], ['/images/office-3.jpg', 'Canvas workspace'], ['/images/office-4.jpg', 'Canvas detail']]
const dig = (o: unknown, path: string) => path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), o)
const empty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)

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

  // About page: copy what the website shows into any empty Studio field.
  const about = await query<Record<string, unknown> & {_id: string} | null>(c, `*[_type == "page" && slug.current == "about" && !(_id in path("drafts.**"))][0]{_id, aboutContent, aboutValuesEyebrow, aboutValuesHeading, aboutValues}`)
  const agentIds = (await query<Array<{_id: string; key: string}>>(c, `*[_type == "agent" && !(_id in path("drafts.**"))]{_id, "key": coalesce(key.current, key)}`)) || []
  if (about) {
    const set: Record<string, unknown> = {}
    const notes: string[] = []
    const site = new URL(req.url).origin
    const upload = async (path: string) => (apply ? {_type: 'image', asset: {_type: 'reference', _ref: await uploadFromUrl(c, site + path, 'images')}} : {_type: 'image'})
    for (const [path, value] of Object.entries(ABOUT_TEXT)) if (empty(dig(about, path))) { set[path] = value; notes.push(`${path.split('.').pop()}: "${value.slice(0, 60)}"`) }
    // The small label above the values heading was typed into the heading box.
    if (empty(about.aboutValuesEyebrow)) { set.aboutValuesEyebrow = 'What We Stand For'; notes.push('values label: "What We Stand For"') }
    if (!about.aboutValuesHeading || String(about.aboutValuesHeading).trim().toLowerCase() === 'what we stand for') { set.aboutValuesHeading = 'Our core values'; notes.push('values heading: "Our core values"') }
    const values = (about.aboutValues as Array<Record<string, unknown>> | undefined) || []
    if (values.some((v, i) => !v.image || String(v.number) !== String(v.number).trim())) {
      set.aboutValues = await Promise.all(values.map(async (v, i) => ({...v, number: String(v.number ?? '').trim() || String(i + 1).padStart(2, '0'), image: v.image || (await upload(OFFICE[i % 4][0]))})))
      notes.push('values: add the hover photos shown on the website')
    }
    if (empty(dig(about, 'aboutContent.gallery'))) {
      set['aboutContent.gallery'] = await Promise.all(OFFICE.map(async ([src, alt], i) => ({_key: `office${i + 1}`, _type: 'object', image: await upload(src), alt})))
      notes.push('gallery: add the 4 office photos')
    }
    if (empty(dig(about, 'aboutContent.agentPanels'))) {
      const panels = []
      for (const p of ABOUT_PANELS) {
        const agent = agentIds.find((a) => a.key === p.key)
        if (!agent) continue
        panels.push({_key: `panel-${p.key}`, _type: 'object', agent: {_type: 'reference', _ref: agent._id}, number: p.number, flip: p.flip, image: await upload(p.photo), bio: p.bio})
        notes.push(`agent panel ${p.number}: ${p.key} with full profile (${p.bio.length} paragraphs) and photo`)
      }
      if (panels.length) set['aboutContent.agentPanels'] = panels
    }
    if (Object.keys(set).length) {
      report.push(`<h3>About page (fill empty fields)</h3><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`)
      mutations.push({patch: {id: about._id, setIfMissing: {aboutContent: {}}}})
      mutations.push({patch: {id: about._id, setIfMissing: {'aboutContent.cta': {}}}})
      mutations.push({patch: {id: about._id, set}})
    }
  }

  // Every other page: copy what the website shows into any empty Studio field.
  const withKeys = (v: unknown) => (Array.isArray(v) ? v.map((x, i) => (x && typeof x === 'object' ? {_key: `d${i + 1}`, ...x} : x)) : v)
  for (const [slug, fields] of Object.entries(PAGE_DEFAULTS)) {
    const doc = await query<Record<string, unknown> & {_id: string} | null>(c, `*[_type == "page" && slug.current == $slug && !(_id in path("drafts.**"))][0]`, {slug})
    if (!doc) {
      // The Sold page has no Sanity document yet: create it with what the website shows.
      if (slug === 'sold') {
        mutations.push({createIfNotExists: {_id: 'page-sold', _type: 'page', title: 'Sold', slug: {_type: 'slug', current: 'sold'}, ...fields}})
        report.push(`<h3>sold page</h3><ul><li>create the Sold page in Sanity with its heading, label and introduction</li></ul>`)
      } else report.push(`<h3>${esc(slug)} page</h3><ul><li>no page in Sanity with this address - skipped</li></ul>`)
      continue
    }
    const set: Record<string, unknown> = {}
    for (const [path, value] of Object.entries(fields)) if (empty(dig(doc, path))) set[path] = withKeys(value)
    if (!Object.keys(set).length) continue
    const parents = [...new Set(Object.keys(set).flatMap((p) => p.split('.').slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join('.'))))].sort((a, b) => a.length - b.length)
    for (const parent of parents) mutations.push({patch: {id: doc._id, setIfMissing: {[parent]: {}}}})
    mutations.push({patch: {id: doc._id, set}})
    report.push(`<h3>${esc(slug)} page (fill empty fields)</h3><ul>${Object.entries(set).map(([p, v]) => `<li>${esc(p.split('.').pop()!)}: ${esc(Array.isArray(v) ? `${v.length} items` : String(v).slice(0, 60))}</li>`).join('')}</ul>`)
  }

  // Site settings: tagline, Google Business link, social links, and all interface text.
  const ss = await query<Record<string, unknown> & {_id: string} | null>(c, `*[_type == "siteSettings" && !(_id in path("drafts.**"))][0]`)
  if (ss) {
    const set: Record<string, unknown> = {}
    const notes: string[] = []
    if (empty(ss.tagline)) { set.tagline = SITE_DEFAULTS.tagline; notes.push('footer tagline') }
    if (empty(ss.googleBusinessProfileUrl)) { set.googleBusinessProfileUrl = SITE_DEFAULTS.googleBusinessProfileUrl; notes.push('Google Business Profile link') }
    const socials = (ss.socialLinks as Array<{platform?: string; url?: string}> | undefined) || []
    const missingSocials = SITE_DEFAULTS.socialLinks.filter((d) => !socials.some((x) => x.platform?.toLowerCase() === d.platform.toLowerCase()))
    if (missingSocials.length) {
      set.socialLinks = [...socials, ...missingSocials.map((d, i) => ({_key: `social-${d.platform.toLowerCase()}-${i}`, ...d}))]
      notes.push(`social links: add ${missingSocials.map((d) => d.platform).join(', ')}`)
    }
    const labels = (ss.labels as Record<string, string> | undefined) || {}
    let labelCount = 0
    for (const [group, g] of Object.entries(LABEL_GROUPS)) for (const [k, v] of Object.entries(g.labels as Record<string, string>)) {
      const f = labelField(`${group}.${k}`)
      if (empty(labels[f])) { set[`labels.${f}`] = v; labelCount++ }
    }
    if (labelCount) notes.push(`interface text: ${labelCount} labels`)
    if (Object.keys(set).length) {
      if (labelCount) mutations.push({patch: {id: ss._id, setIfMissing: {labels: {}}}})
      mutations.push({patch: {id: ss._id, set}})
      report.push(`<h3>Site settings (fill empty fields)</h3><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`)
    }
  }

  // Agent roles: remove stray spaces typed into Studio.
  const roles = (await query<Array<{_id: string; role?: string}>>(c, `*[_type == "agent" && !(_id in path("drafts.**")) && defined(role)]{_id, role}`)) || []
  for (const r of roles) if (r.role && r.role !== r.role.trim()) mutations.push({patch: {id: r._id, set: {role: r.role.trim()}}})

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
