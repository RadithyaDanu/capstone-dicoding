import { useCallback, useEffect, useState } from 'react'
import { getClassification, runClassification, parseError } from '../lib/api'
import { CHANNEL_LABEL, TIER_COLOR, fmtDateTime, fmtDay, fmtIDR, fmtNum } from '../lib/format'
import { ErrorBox, Panel, Spinner } from './ui'

const TIERS = ['High', 'Medium', 'Low']
const pct = (n, total) => (total ? ((n / total) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%' : '0%')

export default function ClassificationPanel({ uploadId, filters }) {
  const [report, setReport] = useState(null) // hasil terakhir (dari database atau dari proses barusan)
  const [run, setRun] = useState(null) // info proses barusan (model, sampel, filter)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)

  // Muat hasil yang sudah tersimpan, kalau ada
  useEffect(() => {
    let alive = true
    getClassification(uploadId)
      .then((d) => alive && d.has_results && setReport(d))
      .catch((e) => alive && setError(parseError(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [uploadId])

  const start = useCallback(async () => {
    setRunning(true)
    setError(null)
    try {
      const body = { upload_id: uploadId }
      for (const k of ['start_date', 'end_date', 'channel']) if (filters[k]) body[k] = filters[k]
      const d = await runClassification(body)
      setReport(d)
      setRun(d)
    } catch (e) {
      setError(parseError(e))
    } finally {
      setRunning(false)
    }
  }, [uploadId, filters])

  return (
    <Panel
      title="Klasifikasi performa konten (model)"
      action={
        <button
          onClick={start}
          disabled={running || loading}
          className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {running ? 'Memproses...' : report ? 'Jalankan ulang' : 'Jalankan klasifikasi'}
        </button>
      }
    >
      <div className="space-y-4">
        {running && (
          <div className="flex items-start gap-2 rounded-md bg-brand/5 p-3 text-sm text-brand-dark" aria-live="polite">
            <Spinner className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Model sedang menilai konten sesuai filter di atas. Biasanya beberapa detik, tapi kalau layanan model baru
              bangun bisa sampai 1-2 menit. Jangan tutup halaman ini.
            </span>
          </div>
        )}

        <ErrorBox error={error} onRetry={running ? undefined : start} />

        {loading && !report && (
          <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="h-4 w-4" /> Memuat hasil tersimpan...</div>
        )}

        {!loading && !report && !running && !error && (
          <p className="text-sm text-muted">
            Model akan memberi label High, Medium, atau Low untuk tiap konten berdasarkan jenis kreator, format video,
            hook, views, engagement, dan klik produk. Atur filter di atas dulu kalau mau menilai sebagian data saja,
            lalu klik Jalankan klasifikasi.
          </p>
        )}

        {report && <ClassificationReport report={report} run={run} />}
      </div>
    </Panel>
  )
}

function filterText(f) {
  if (!f) return null
  const parts = []
  if (f.channel) parts.push(`kanal ${CHANNEL_LABEL[f.channel] || f.channel}`)
  if (f.start_date || f.end_date) parts.push(`tanggal ${f.start_date ? fmtDay(f.start_date) : 'awal'} sampai ${f.end_date ? fmtDay(f.end_date) : 'akhir'}`)
  return parts.length ? parts.join(', ') : 'semua data'
}

// Dipisah supaya mudah dites: murni menampilkan data laporan
export function ClassificationReport({ report, run }) {
  const total = report.total
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        {run ? (
          <>
            Model {run.model_name} menilai {fmtNum(run.rows_classified)} dari {fmtNum(run.rows_available)} baris
            {run.sampled ? ' (sampel acak yang tetap)' : ''}. Filter: {filterText(run.filters)}.
            {run.rows_skipped > 0 && ` ${fmtNum(run.rows_skipped)} baris dilewati karena datanya tidak lengkap.`}
          </>
        ) : (
          <>
            Hasil klasifikasi terakhir ({fmtNum(total)} konten, {fmtDateTime(report.classified_at)}). Filter yang dipakai
            waktu itu tidak tersimpan. Jalankan ulang untuk menilai sesuai filter sekarang.
          </>
        )}
      </p>

      <div>
        <div
          className="flex h-4 overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={TIERS.map((t) => `${t} ${pct(report.summary[t], total)}`).join(', ')}
        >
          {TIERS.map((t) => (
            <div key={t} style={{ width: `${total ? ((report.summary[t] / total) * 100).toFixed(2) : 0}%`, background: TIER_COLOR[t] }} />
          ))}
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-3 text-sm">
          {TIERS.map((t) => (
            <li key={t}>
              <span className="flex items-center gap-2 text-muted">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TIER_COLOR[t] }} />
                {t}
              </span>
              <span className="block text-xl font-bold">{fmtNum(report.summary[t])}</span>
              <span className="text-muted">{pct(report.summary[t], total)}</span>
            </li>
          ))}
        </ul>
      </div>

      {report.by_channel?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="pb-2 pr-3 font-medium">Kanal</th>
                {TIERS.map((t) => <th key={t} className="pb-2 pr-3 text-right font-medium">{t}</th>)}
                <th className="pb-2 text-right font-medium">Porsi Low</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {report.by_channel.map((c) => (
                <tr key={c.channel}>
                  <td className="py-2 pr-3 font-medium">{CHANNEL_LABEL[c.channel] || c.channel}</td>
                  {TIERS.map((t) => <td key={t} className="py-2 pr-3 text-right">{fmtNum(c[t])}</td>)}
                  <td className="py-2 text-right">{pct(c.Low, c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <ExampleTable
          title="Konten Low dengan views terbanyak"
          hint="Banyak ditonton tapi dinilai rendah: kandidat untuk dievaluasi."
          rows={report.low_examples}
          columns={[
            { label: 'Views', value: (r) => fmtNum(r.video_views) },
            { label: 'Engagement', value: (r) => (r.engagement_rate == null ? '-' : r.engagement_rate.toLocaleString('id-ID', { maximumFractionDigits: 2 }) + '%') },
          ]}
        />
        <ExampleTable
          title="Konten High dengan GMV tertinggi"
          hint="Contoh konten yang bisa ditiru formatnya."
          rows={report.high_examples}
          columns={[
            { label: 'Pesanan', value: (r) => fmtNum(r.orders) },
            { label: 'GMV', value: (r) => fmtIDR(r.gmv_idr) },
          ]}
        />
      </div>

      <p className="text-xs text-muted">
        Model membaca engagement, views produk, dan klik produk, jadi label ini menandai konten yang performanya
        tinggi atau rendah, bukan menjelaskan penyebabnya.
      </p>
    </div>
  )
}

function ExampleTable({ title, hint, rows, columns }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mb-2 text-xs text-muted">{hint}</p>
      {!rows?.length ? (
        <p className="text-sm text-muted">Tidak ada konten di kelompok ini.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="pb-2 pr-3 font-medium">Produk</th>
                {columns.map((c) => <th key={c.label} className="pb-2 pr-3 text-right font-medium">{c.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.record_id}>
                  <td className="py-2 pr-3">
                    <span className="block font-medium">{r.product_name}</span>
                    <span className="text-xs text-muted">{CHANNEL_LABEL[r.channel] || r.channel} · {r.creator_tier} · {r.video_format}</span>
                  </td>
                  {columns.map((c) => <td key={c.label} className="py-2 pr-3 text-right">{c.value(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
