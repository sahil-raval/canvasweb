/**
 * GET /api/admin/wiring-check?key=SYNC_SECRET
 *
 * Checks that every text field typed into Sanity really shows on the live website:
 * reads each page's fields from Sanity, loads that page, and reports any text that is missing.
 * Read-only: nothing is changed.
 */
import {query, sanityConfig} from '@/lib/agentbox/sanity-write'
import {secretFrom, secretMatches} from '@/lib/security'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const PATHS: Record<string, string> = {home: '/', listings: '/listings', sold: '/sold', rent: '/rent', about: '/about', contact: '/contact', journal: '/journal'}
// Keys that hold links, ids, images or settings rather than visible text.
const SKIP = /^(_|slug$|href$|.*Href$|seo$|image$|heroImage$|gallery$|asset$|agent$|icon$|flip$|number$|title$|categoryColor$)/
// Text that only appears in some situations (no results, no rentals available now, a hover hint).
const CONDITIONAL = /(empty|filteredEmpty|upcoming|available|manifestoHint|noResults)/i

const norm = (s: string) =>
  s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;|&apos;|&rsquo;|&lsquo;|’|‘/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;|“|”/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim()

function strings(v: unknown, path: string, out: Array<[string, string]>) {
  if (typeof v === 'string') {
    const t = v.trim()
    if (t.length >= 4 && !/^(\/|#|https?:|mailto:|tel:)/.test(t)) out.push([path, t])
  } else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) if (!SKIP.test(k)) strings(x, path ? `${path}.${k}` : k, out)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]!)

export async function GET(req: Request) {
  if (!secretMatches(secretFrom(req, 'key'), [process.env.SYNC_SECRET])) return new Response('Unauthorised', {status: 401})
  const c = sanityConfig()
  const origin = new URL(req.url).origin
  const pages = (await query<Array<Record<string, unknown> & {slug?: string}>>(c, `*[_type == "page" && !(_id in path("drafts.**"))]{..., "slug": slug.current}`)) || []
  const firstArticle = await query<string | null>(c, `*[_type == "journalArticle" && !(_id in path("drafts.**"))] | order(publishedAt desc)[0].slug.current`)
  const htmlCache = new Map<string, string>()
  const load = async (path: string) => {
    if (!htmlCache.has(path)) htmlCache.set(path, norm(await (await fetch(origin + path, {cache: 'no-store'})).text()))
    return htmlCache.get(path)!
  }

  let ok = 0
  const missing: string[] = []
  const conditional: string[] = []
  for (const p of pages) {
    const path = p.slug && PATHS[p.slug]
    if (!path) continue
    const fields: Array<[string, string]> = []
    const {slug, ...rest} = p
    void slug
    strings(rest, '', fields)
    for (const [field, text] of fields) {
      // Article call-to-action text shows on each article, not on the Journal list.
      const where = /articleCta/.test(field) && firstArticle ? `/journal/${firstArticle}` : path
      const html = await load(where)
      // Long text is checked on its first 60 characters; headings may be split over lines.
      const probe = norm(text).slice(0, 60).replace(/[.…]+$/, '').trim()
      if (html.includes(probe)) ok++
      else (CONDITIONAL.test(field) ? conditional : missing).push(`${p.slug} → ${field}: "${text.slice(0, 70)}"`)
    }
  }
  const body = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Sanity wiring check</title>
<body style="font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 16px;line-height:1.5">
<h2>${missing.length ? `${missing.length} field(s) in Sanity are not showing on the website` : 'Every Sanity text field shows on the website'}</h2>
<p>Checked ${ok + missing.length + conditional.length} fields across ${htmlCache.size} pages. Showing correctly: ${ok}.</p>
${missing.length ? `<h3>Not showing</h3><ul>${missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
${conditional.length ? `<h3>Only shown in some situations (not an error)</h3><ul>${conditional.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
</body>`
  return new Response(body, {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}})
}
