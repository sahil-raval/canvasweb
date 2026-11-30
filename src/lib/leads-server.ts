import 'server-only'
import {randomUUID} from 'node:crypto'
import {mutate, sanityConfig} from '@/lib/agentbox/sanity-write'

/**
 * Saves a website enquiry as a "Lead" in Sanity.
 * The document ID starts with "lead." - Sanity keeps documents with a dot in their ID private,
 * so leads are only visible to people logged in to Sanity Studio, never on the public API.
 */
export interface LeadInput {
  name: string
  email: string
  phone: string
  enquiryType: string
  message: string
  property: string
  context: Record<string, string | undefined>
}

export async function saveLead(d: LeadInput, problem?: string) {
  if (!process.env.SANITY_WRITE_TOKEN) return
  const c = d.context
  const clean = (v?: string) => (v ? v.slice(0, 300) : undefined)
  await mutate(sanityConfig(), [
    {
      create: {
        _id: `lead.${randomUUID()}`,
        _type: 'lead',
        name: d.name,
        email: d.email,
        phone: d.phone || undefined,
        enquiryType: d.enquiryType,
        property: d.property || undefined,
        message: d.message || undefined,
        status: 'new',
        receivedAt: new Date().toISOString(),
        problem,
        tracking: {
          _type: 'leadTracking',
          source: clean(c.source) || 'Direct',
          formType: clean(c.formType),
          page: clean(c.page),
          landingPage: clean(c.landingPage),
          referrer: clean(c.referrer),
          utmSource: clean(c.utm_source),
          utmMedium: clean(c.utm_medium),
          utmCampaign: clean(c.utm_campaign),
          utmTerm: clean(c.utm_term),
          utmContent: clean(c.utm_content),
          adClickId: clean(c.gclid || c.fbclid || c.msclkid),
          firstVisit: clean(c.firstSeen),
        },
      },
    },
  ])
}
