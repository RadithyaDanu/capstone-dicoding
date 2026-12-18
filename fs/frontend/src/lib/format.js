const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 })
const full = new Intl.NumberFormat('id-ID')

export const fmtNum = (n) => full.format(Number(n) || 0)
export const fmtCompact = (n) => compact.format(Number(n) || 0)
export const fmtIDR = (n) => 'Rp ' + compact.format(Number(n) || 0)
export const fmtIDRFull = (n) => 'Rp ' + full.format(Math.round(Number(n) || 0))

export const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export const fmtDay = (iso) => {
  const [y, m, d] = String(iso).split('-')
  return `${d}/${m}/${y.slice(2)}`
}

export const CHANNEL_LABEL = {
  seller_content: 'Seller Content',
  affiliate: 'Affiliate',
  ads: 'Ads',
}

export const CHANNEL_COLOR = {
  seller_content: '#0f6b54',
  affiliate: '#e3a72f',
  ads: '#3b5b8c',
}

export const TIER_COLOR = { High: '#0f6b54', Medium: '#e3a72f', Low: '#b4492f' }
