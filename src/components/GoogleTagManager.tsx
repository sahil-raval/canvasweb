import Script from 'next/script'

/** Google Tag Manager. The container ID is set in Sanity (Site settings > Tracking). */
const valid = (id?: string) => (id && /^GTM-[A-Z0-9]{4,12}$/.test(id.trim()) ? id.trim() : null)

export function GoogleTagManagerHead({id}: {id?: string}) {
  const gtm = valid(id)
  if (!gtm) return null
  return (
    <Script id="gtm" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}
    </Script>
  )
}

export function GoogleTagManagerBody({id}: {id?: string}) {
  const gtm = valid(id)
  if (!gtm) return null
  return (
    <noscript>
      <iframe src={`https://www.googletagmanager.com/ns.html?id=${gtm}`} height="0" width="0" style={{display: 'none', visibility: 'hidden'}} title="Google Tag Manager" />
    </noscript>
  )
}
