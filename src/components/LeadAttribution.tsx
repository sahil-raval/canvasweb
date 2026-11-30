'use client'

import {useEffect} from 'react'
import {usePathname} from 'next/navigation'
import {captureAttribution} from '@/lib/leads'

/** Remembers where the visitor came from, so enquiries show their source. */
export function LeadAttribution() {
  const pathname = usePathname()
  useEffect(() => captureAttribution(), [pathname])
  return null
}
