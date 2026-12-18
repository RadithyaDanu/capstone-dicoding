import { useEffect, useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { getDashboard, getUpload, parseError } from '../lib/api'
import {
  CHANNEL_COLOR, CHANNEL_LABEL, TIER_COLOR,
  fmtCompact, fmtDay, fmtIDR, fmtIDRFull, fmtNum,
} from '../lib/format'
import { ErrorBox, Panel, Spinner } from './ui'

const METRICS = {
  gmv: { label: 'GMV', money: true },
  orders: { label: 'Pesanan', money: false },
  views: { label: 'Views', money: false },
  spend: { label: 'Biaya iklan', money: true },
}

const EMPTY_FILTERS = { start_date: '', end_date: '', channel: '' }

export default function Dashboard({ uploadId, onBack }) {
  const [meta, setMeta] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [metric, setMetric] = useState('gmv')
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let alive = true
    getUpload(uploadId)
      .then((m) => alive && setMeta(m))
      .catch((e) => alive && setError(parseError(e)))
    return () => { alive = false }
  }, [uploadId, retryKey])

  useEffect(() => {
    let alive = true
    if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) {
      setError({ message: 'Tanggal mulai tidak boleh setelah tanggal akhir.' })
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const params = { upload_id: uploadId }
    for (const k of ['start_date', 'end_date', 'channel']) if (filters[k]) params[k] = filters[k]
    getDashboard(params)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(parseError(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [uploadId, filters, retryKey])

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }))
  const isFiltered = Object.values(filters).some(Boolean)

  const trend = useMemo(
    () => (data?.trend || []).map((t) => ({
      date: t.date, gmv: Number(t.gmv), orders: Number(t.orders), views: Number(t.views), spend: Number(t.spend),
    })),
    [data],
  )
  const byChannel = useMemo(
    () => (data?.by_channel || []).map((c) => ({ ...c, gmv: Number(c.gmv), label: CHANNEL_LABEL[c.channel] || c.channel })),
    [data],
  )
  const tiers = useMemo(
    () => (data?.tier_distribution || []).map((t) => ({ tier: t.tier, total: Number(t.total) })),
    [data],
  )

  const m = METRICS[metric]
  const tipValue = (v) => (m.money ? fmtIDRFull(v) : fmtNum(v))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{meta?.filename || 'Dashboard'}</h1>
          <p className="text-sm text-muted">
            {meta ? `${fmtNum(meta.row_count)} baris data` : 'Memuat data...'}
          </p>
        </div>
        <button onClick={onBack} className="rounded-md border border-line bg-white px-3 py-1.5 text-sm font-medium hover:bg-paper">
          Ganti dataset
        </button>
      </div>

      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Dari tanggal</span>
            <input
              type="date" value={filters.start_date} onChange={set('start_date')}
              min={meta?.date_range?.start} max={filters.end_date || meta?.date_range?.end}
              className="rounded-md border border-line px-2 py-1.5"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Sampai tanggal</span>
            <input
              type="date" value={filters.end_date} onChange={set('end_date')}
              min={filters.start_date || meta?.date_range?.start} max={meta?.date_range?.end}
              className="rounded-md border border-line px-2 py-1.5"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Kanal</span>
            <select value={filters.channel} onChange={set('channel')} className="rounded-md border border-line px-2 py-1.5">
              <option value="">Semua kanal</option>
              {(meta?.channels || []).map((c) => (
                <option key={c} value={c}>{CHANNEL_LABEL[c] || c}</option>
              ))}
            </select>
          </label>
          {isFiltered && (
            <button onClick={() => setFilters(EMPTY_FILTERS)} className="pb-1.5 text-sm font-medium text-brand hover:underline">
              Hapus filter
            </button>
          )}
          {loading && <Spinner className="mb-1.5 h-5 w-5 text-brand" />}
        </div>
      </Panel>

      <ErrorBox error={error} onRetry={() => setRetryKey((k) => k + 1)} />

      {!data && loading && (
        <div className="flex items-center gap-2 py-10 text-muted"><Spinner /> Memuat dashboard...</div>
      )}

      {data?.empty && !error && (
        <Panel>
          <div className="py-8 text-center">
            <p className="font-semibold">Tidak ada data untuk filter ini</p>
            <p className="mt-1 text-sm text-muted">Coba perluas rentang tanggal atau pilih kanal lain.</p>
            {isFiltered && (
              <button onClick={() => setFilters(EMPTY_FILTERS)} className="mt-4 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
                Tampilkan semua data
              </button>
            )}
          </div>
        </Panel>
      )}

      {data && !data.empty && !error && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <Kpis kpi={data.kpi} />

          <Panel
            title={`Tren harian: ${m.label}`}
            action={
              <div className="flex gap-1" role="group" aria-label="Pilih metrik grafik">
                {Object.entries(METRICS).map(([key, v]) => (
                  <button
                    key={key} onClick={() => setMetric(key)} aria-pressed={metric === key}
                    className={`rounded-md px-2.5 py-1 text-sm font-medium ${
                      metric === key ? 'bg-brand text-white' : 'text-muted hover:bg-paper'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            }
          >
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#dbe3e0" vertical={false} />
                <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={36} tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={fmtCompact} width={56} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [tipValue(v), m.label]} labelFormatter={fmtDay} />
                <Line type="monotone" dataKey={metric} stroke="#0f6b54" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-5">
            <Panel title="GMV per kanal" className="lg:col-span-3">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={byChannel} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#dbe3e0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={fmtCompact} width={56} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => [fmtIDRFull(v), 'GMV']} />
                  <Bar dataKey="gmv" radius={[4, 4, 0, 0]}>
                    {byChannel.map((c) => <Cell key={c.channel} fill={CHANNEL_COLOR[c.channel] || '#5d6d68'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Panel>

            <Panel title="Sebaran tingkat performa konten" className="lg:col-span-2">
              {tiers.length === 0 ? (
                <p className="text-sm text-muted">Data ini tidak punya label performa (High/Medium/Low).</p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={180}>
                    <PieChart>
                      <Pie data={tiers} dataKey="total" nameKey="tier" innerRadius={50} outerRadius={80} paddingAngle={2}>
                        {tiers.map((t) => <Cell key={t.tier} fill={TIER_COLOR[t.tier] || '#5d6d68'} />)}
                      </Pie>
                      <Tooltip formatter={(v, n) => [fmtNum(v) + ' baris', n]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <ul className="mt-2 space-y-1 text-sm">
                    {tiers.map((t) => (
                      <li key={t.tier} className="flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TIER_COLOR[t.tier] }} />
                          {t.tier}
                        </span>
                        <span className="text-muted">{fmtNum(t.total)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="5 produk dengan GMV tertinggi"><ProductTable rows={data.top_products} /></Panel>
            <Panel title="5 produk dengan GMV terendah"><ProductTable rows={data.bottom_products} /></Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ComingSoon
              title="Klasifikasi performa konten"
              text="Label High, Medium, dan Low per konten akan tampil di sini setelah layanan model siap."
            />
            <ComingSoon
              title="Ringkasan dan rekomendasi AI"
              text="Ringkasan temuan dan saran langkah awal akan tampil di sini setelah layanan Generative AI terhubung."
            />
          </div>
        </div>
      )}
    </div>
  )
}

function Kpis({ kpi }) {
  const items = [
    { label: 'GMV', value: fmtIDR(kpi.total_gmv), hint: fmtIDRFull(kpi.total_gmv) },
    { label: 'Pesanan', value: fmtNum(kpi.total_orders) },
    { label: 'Views video', value: fmtCompact(kpi.total_views), hint: fmtNum(kpi.total_views) },
    { label: 'Engagement', value: fmtCompact(kpi.total_engagements), hint: fmtNum(kpi.total_engagements) },
    { label: 'Biaya iklan', value: fmtIDR(kpi.total_spend), hint: fmtIDRFull(kpi.total_spend) },
    { label: 'ROAS iklan', value: kpi.roas_ads == null ? '-' : `${Number(kpi.roas_ads).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x` },
    { label: 'Komisi affiliate', value: fmtIDR(kpi.total_commission), hint: fmtIDRFull(kpi.total_commission) },
    { label: 'Jumlah baris data', value: fmtNum(kpi.total_rows) },
  ]
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="bg-white p-4" title={it.hint}>
          <p className="text-sm text-muted">{it.label}</p>
          <p className="mt-1 text-2xl font-bold">{it.value}</p>
        </div>
      ))}
    </div>
  )
}

function ProductTable({ rows }) {
  if (!rows?.length) return <p className="text-sm text-muted">Belum ada data produk.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="pb-2 pr-3 font-medium">Produk</th>
            <th className="pb-2 pr-3 text-right font-medium">Pesanan</th>
            <th className="pb-2 text-right font-medium">GMV</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((p) => (
            <tr key={p.product_id}>
              <td className="py-2 pr-3">
                <span className="block font-medium">{p.product_name}</span>
                <span className="text-xs text-muted">{p.product_category}</span>
              </td>
              <td className="py-2 pr-3 text-right">{fmtNum(p.orders)}</td>
              <td className="py-2 text-right" title={fmtIDRFull(p.gmv)}>{fmtIDR(p.gmv)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ComingSoon({ title, text }) {
  return (
    <section className="rounded-lg border border-dashed border-line bg-white/60 p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </section>
  )
}
