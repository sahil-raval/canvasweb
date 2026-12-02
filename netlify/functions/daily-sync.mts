/**
 * Netlify scheduled function: copies new or changed Agentbox listings to the website once a day
 * (19:00 UTC = about 6am in Geelong). Same job as the Vercel Cron in vercel.json.
 * Needs CRON_SECRET in Netlify's environment variables.
 */
export default async function dailySync() {
  const base = process.env.URL
  const secret = process.env.CRON_SECRET
  if (!base || !secret) {
    console.log('daily-sync: URL or CRON_SECRET not set - skipping')
    return new Response('skipped')
  }
  // A new listing with many photos can take a few rounds; each round continues where the last stopped.
  for (let round = 1; round <= 3; round++) {
    const res = await fetch(`${base}/api/feedsync-sync`, {headers: {Authorization: `Bearer ${secret}`, Accept: 'application/json'}})
    const report = (await res.json().catch(() => ({}))) as {complete?: boolean; created?: string[]; updated?: string[]; removed?: string[]}
    console.log(`daily-sync round ${round}: status ${res.status}, complete ${report.complete}, created ${report.created?.length ?? 0}, updated ${report.updated?.length ?? 0}, removed ${report.removed?.length ?? 0}`)
    if (!res.ok || report.complete !== false) break
  }
  return new Response('ok')
}

export const config = {schedule: '0 19 * * *'}
