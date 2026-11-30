/**
 * Small interface text used across the website (labels, buttons, form fields).
 * This one list drives both the website defaults and the "Interface text" fields in Sanity
 * (Site settings > Interface text), so every word on the site can be changed without code.
 * Keep this file free of Next.js / React imports: Sanity Studio imports it too.
 */
export const LABEL_GROUPS = {
  general: {
    title: 'General',
    labels: {
      scroll: 'Scroll',
      callUs: 'Call us',
      emailUs: 'Email us',
      phone: 'Phone',
      email: 'Email',
      location: 'Location',
      hours: 'Hours',
      followUs: 'Follow us',
      yourAgents: 'Your agents',
      region: 'Geelong region, Victoria',
      questions: 'Questions',
      inShort: 'In short',
      readAllReviews: 'Read all reviews on Google',
      leaveReview: 'Worked with us? Leave a review',
      notFoundTitle: 'Page not found',
      notFoundText: "We couldn't find the page you were looking for. It might have been moved or doesn't exist.",
      notFoundButton: 'Return to home',
      navButton: 'Appraisal',
    },
  },
  footer: {
    title: 'Footer',
    labels: {
      navigation: 'Navigation',
      contact: 'Contact',
      ctaHeading: 'Ready to move?',
      ctaBody: "Book a no-obligation property appraisal with Geelong's most trusted independent agency.",
      ctaButton: 'Book appraisal',
    },
  },
  listing: {
    title: 'Property pages (buy and sold)',
    labels: {
      priceGuide: 'Price guide',
      aboutProperty: 'About this property',
      features: 'Property features',
      gallery: 'Photo gallery',
      enquire: 'Enquire about this property',
      continueBrowsing: 'Continue browsing',
      moreProperties: 'More properties',
      notFound: 'Property not found',
      propertyDocument: 'Property document',
      floorPlan: 'Floor plan',
      viewPdf: 'View PDF',
      viewFloorPlanPdf: 'View floor plan PDF',
      landSize: 'Land size',
      propertyType: 'Property type',
      landArea: 'Land area',
      clearFilters: 'Clear filters',
      searchPlaceholder: 'Search suburb, street or postcode…',
      sendEnquiry: 'Send enquiry',
      viewProperty: 'View property',
    },
  },
  rental: {
    title: 'Rental pages',
    labels: {
      rentalProperties: 'Rental properties',
      forRent: 'For rent',
      availableNow: 'Available now',
      weeklyRent: 'Weekly rent',
      tenancyDetails: 'Tenancy details',
      rentalSummary: 'Rental summary',
      propertyManager: 'Your property manager',
      bookInspection: 'Book an inspection',
      moreRentals: 'More rentals',
      available: 'Available',
      bond: 'Bond',
      leaseTerm: 'Lease term',
      lease: 'Lease',
      furnished: 'Furnished',
      pets: 'Pets',
    },
  },
  forms: {
    title: 'Forms',
    labels: {
      fullName: 'Full name',
      emailAddress: 'Email address',
      phoneNumber: 'Phone number',
      message: 'Message',
      enquirySent: 'Enquiry sent',
      namePlaceholder: 'Jane Doe',
      phonePlaceholder: '0400 000 000',
      emailPlaceholder: 'jane@example.com',
      messagePlaceholder: 'Tell us about your property goals…',
      lookingTo: "I'm looking to…",
      howCanWeHelp: 'How can we help?',
      submit: 'Send my enquiry',
      sending: 'Sending…',
      successTitle: 'Message sent',
      successText: 'Our team will review your enquiry and get back to you within one business day.',
      errorTitle: 'Could not send your message',
    },
  },
  journal: {
    title: 'Journal',
    labels: {
      theJournal: 'The Journal',
      featuredStory: 'Featured story',
      readArticle: 'Read article',
      continueReading: 'Continue reading',
      moreFromJournal: 'More from the Journal',
      articleNotFound: 'Article not found.',
      returnToJournal: 'Return to the Journal',
      showMore: 'Show more articles',
    },
  },
  suburb: {
    title: 'Suburb pages',
    labels: {
      registerInterest: 'Register your interest',
      appraisalText: 'Get a free, no-obligation appraisal from a local agent.',
      bookAppraisal: 'Book an appraisal',
      nothingListed: 'Nothing listed right now in',
      tellYouFirst: 'and we will tell you first.',
      noMatches: 'No matching properties right now.',
      indexEyebrow: 'Local knowledge',
      indexHeading: 'Geelong suburbs we cover',
      indexIntro: 'Suburb guides with current listings and recent sales.',
      indexEmpty: 'Suburb guides are coming soon.',
    },
  },
} as const

type Groups = typeof LABEL_GROUPS
export type LabelKey = {[G in keyof Groups]: `${G & string}.${keyof Groups[G]['labels'] & string}`}[keyof Groups]

/** Sanity field name for a label, e.g. "listing.priceGuide" -> "listing_priceGuide". */
export const labelField = (key: string) => key.replace('.', '_')

export function defaultLabel(key: LabelKey): string {
  const [g, k] = key.split('.') as [keyof Groups, string]
  return (LABEL_GROUPS[g].labels as Record<string, string>)[k]
}
