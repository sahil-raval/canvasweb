'use client'

import {createContext, useContext, type ReactNode} from 'react'
import type {CmsContent} from './types'
import {defaultLabel, labelField, type LabelKey} from './labels'

const CmsContext = createContext<CmsContent | null>(null)

/** Content is loaded on the server and passed down once, so pages render with real data in the HTML. */
export function CmsProvider({content, children}: {content: CmsContent; children: ReactNode}) {
  return <CmsContext.Provider value={content}>{children}</CmsContext.Provider>
}

export function useCms(): CmsContent {
  const value = useContext(CmsContext)
  if (!value) throw new Error('useCms must be used inside <CmsProvider>')
  return value
}

/** Interface text from Sanity (Site settings > Interface text), falling back to the built-in wording. */
export function useT() {
  const value = useContext(CmsContext)
  const labels = value?.siteSettings?.labels
  return (key: LabelKey): string => labels?.[labelField(key)]?.trim() || defaultLabel(key)
}

/** Same as useT, as a tiny component for use directly inside JSX. */
export function T({k}: {k: LabelKey}) {
  return <>{useT()(k)}</>
}
