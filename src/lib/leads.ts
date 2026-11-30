/**
 * Lead tracking (browser side).
 * - Remembers where a visitor came from (Google, an ad campaign, Facebook, another website) on their first page.
 * - Sends that with every enquiry so each lead shows its source in the email and in Sanity (Leads).
 * - Tells Google Tag Manager about every successful enquiry ("generate_lead" event) for GA4 / Google Ads conversions.
 * Nothing here identifies a person until they choose to submit a form.
 */
const KEY = 'cre_attribution'
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid'] as const

export type Attribution = Partial<Record<(typeof PARAMS)[number] | 'referrer' | 'landingPage' | 'firstSeen', string>>

const read = (store: Storage | undefined): Attribution | null => {
  try {
    return JSON.parse(store?.getItem(KEY) || 'null')
  } catch {
    return null
  }
}

/** Call once per page view. Keeps the first source of the visit; a new ad click replaces it. */
export function captureAttribution() {
  if (typeof window === 'undefined') return
  try {
    const url = new URL(window.location.href)
    const fromUrl: Attribution = {}
    for (const p of PARAMS) {
      const v = url.searchParams.get(p)
      if (v) fromUrl[p] = v.slice(0, 150)
    }
    const existing = read(window.localStorage)
    const externalReferrer = document.referrer && new URL(document.referrer).host !== url.host ? document.referrer : ''
    if (existing && !Object.keys(fromUrl).length) return
    const next: Attribution = {
      ...fromUrl,
      referrer: externalReferrer.slice(0, 300) || existing?.referrer || '',
      landingPage: (url.pathname + url.search).slice(0, 300),
      firstSeen: new Date().toISOString(),
    }
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage can be blocked (private mode); tracking is optional.
  }
}

/** A plain-English source, e.g. "Google Ads", "Google search", "facebook / cpc", "Direct". */
export function describeSource(a: Attribution | null | undefined): string {
  if (!a) return 'Direct'
  if (a.gclid) return 'Google Ads'
  if (a.fbclid && !a.utm_source) return 'Facebook / Instagram'
  if (a.msclkid) return 'Microsoft Ads'
  if (a.utm_source) return [a.utm_source, a.utm_medium].filter(Boolean).join(' / ')
  if (a.referrer) {
    let host = ''
    try {
      host = new URL(a.referrer).host.replace(/^www\./, '')
    } catch {
      return 'Referral'
    }
    if (/google\./.test(host)) return 'Google search'
    if (/bing\.com/.test(host)) return 'Bing search'
    if (/facebook|instagram|fb\.com/.test(host)) return 'Facebook / Instagram'
    if (/realestate\.com\.au|domain\.com\.au/.test(host)) return host
    if (/chatgpt|openai|perplexity|gemini\.google|copilot/.test(host)) return `AI assistant (${host})`
    return host
  }
  return 'Direct'
}

/** Extra details sent with an enquiry. */
export function leadContext(formType: string) {
  const a = typeof window === 'undefined' ? null : read(window.localStorage)
  return {
    formType,
    page: typeof window === 'undefined' ? '' : window.location.pathname.slice(0, 300),
    source: describeSource(a),
    ...(a || {}),
  }
}

type DataLayerWindow = Window & {dataLayer?: Record<string, unknown>[]}

/** Tell Google Tag Manager about a successful enquiry (no personal details are sent). */
export function trackLead(formType: string, enquiryType: string) {
  if (typeof window === 'undefined') return
  const w = window as DataLayerWindow
  w.dataLayer = w.dataLayer || []
  w.dataLayer.push({event: 'generate_lead', form_type: formType, enquiry_type: enquiryType, lead_source: leadContext(formType).source})
}
