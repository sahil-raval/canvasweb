/**
 * GET /api/feedsync-sync?key=SYNC_SECRET
 *
 * Copies listings from FeedSync (Agentbox) into Sanity, then refreshes the website cache.
 *   &dry=1    preview only, nothing changes
 *   &force=1  rewrite every listing even if Agentbox has not changed it
 *   &process=0 skip asking FeedSync to process new Agentbox files first
 * Also accepts `Authorization: Bearer <SYNC_SECRET|CRON_SECRET>` (GitHub Action / cron).
 */
import {revalidateTag} from 'next/cache'
import {processFeed, runSync, type SyncReport} from '@/lib/agentbox/sync'
import {CMS_TAG} from '@/lib/cms/config'
import {secretFrom, secretMatches} from '@/lib/security'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

function authorised(req: Request) {
  return secretMatches(secretFrom(req, 'key'), [process.env.SYNC_SECRET, process.env.CRON_SECRET])
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!)

function html(r: SyncReport) {
  const list = (title: string, items: string[]) =>
    items.length ? `<h3>${title} (${items.length})</h3><ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''
  const headline = r.dryRun
    ? 'Preview only - nothing was changed'
    : r.complete
      ? 'Listings are up to date'
      : 'Partly done - please open this link again to finish copying photos'
  return `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">
<title>Listings sync</title>
<body style="font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.5">
<h2>${esc(headline)}</h2>
<p>Feed: ${Object.entries(r.feedCounts).filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join(', ') || 'empty'}
 &middot; Files copied: ${r.uploads} &middot; ${(r.durationMs / 1000).toFixed(1)}s</p>
${list('New on website', r.created)}${list('Updated', r.updated)}${list('No change', r.unchanged)}
${list('Removed from website', r.removed)}${list('Not shown (status)', r.skipped)}${list('Warnings', r.warnings)}
</body>`
}

export async function GET(req: Request) {
  if (!authorised(req)) return new Response('Unauthorised', {status: 401})
  const url = new URL(req.url)
  const wantsHtml = (req.headers.get('accept') || '').includes('text/html')
  try {
    const dryRun = url.searchParams.get('dry') === '1'
    // Netlify stops server tasks much sooner than Vercel; the sync carries on from where it stopped next time.
    const budget = Number(process.env.SYNC_TIME_BUDGET_MS) || (process.env.NETLIFY ? 7_000 : 240_000)
    // 1. Ask FeedSync to process new Agentbox files (replaces pressing "Process Feed" by hand).
    const processed = dryRun || url.searchParams.get('process') === '0'
      ? null
      : await processFeed(process.env.NETLIFY ? 4_000 : 60_000)
    // 2. Copy FeedSync's listings into Sanity.
    const report = await runSync({
      dryRun,
      force: url.searchParams.get('force') === '1',
      timeBudgetMs: Math.max(3_000, budget - (processed?.ms ?? 0)),
    })
    if (processed && !processed.ok) report.warnings.unshift(processed.note)
    const changed = report.created.length + report.updated.length + report.removed.length > 0
    // Show the new listing data on the website straight away.
    if (!report.dryRun && changed) revalidateTag(CMS_TAG, {expire: 0})
    return wantsHtml
      ? new Response(html(report), {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}})
      : Response.json(report, {headers: {'Cache-Control': 'no-store'}})
  } catch (e) {
    const message = (e as Error).message
    console.error('[feedsync-sync]', e)
    return wantsHtml
      ? new Response(
          `<!doctype html><meta charset="utf-8"><h2>Sync failed</h2><p>${esc(message)}</p><p>Nothing was removed from the website.</p>`,
          {status: 500, headers: {'Content-Type': 'text/html; charset=utf-8'}},
        )
      : Response.json({ok: false, error: message}, {status: 500})
  }
}
