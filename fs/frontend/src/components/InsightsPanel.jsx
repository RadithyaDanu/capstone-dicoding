import { useCallback, useEffect, useState } from 'react'
import { getInsights, runInsights, parseError } from '../lib/api'
import { CHANNEL_LABEL, fmtDateTime, fmtDay } from '../lib/format'
import { ErrorBox, Panel, Spinner } from './ui'

const PRIORITY = {
  tinggi: ['Prioritas tinggi', 'bg-rose/10 text-rose'],
  sedang: ['Prioritas sedang', 'bg-gold/20 text-ink'],
  rendah: ['Prioritas rendah', 'bg-sky/10 text-sky'],
}

export default function InsightsPanel({ uploadId, filters }) {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)

  // Muat ringkasan terakhir yang tersimpan, kalau ada
  useEffect(() => {
    let alive = true
    getInsights(uploadId)
      .then((d) => alive && d.has_results && setResult(d))
      .catch((e) => alive && setError(parseError(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [uploadId])

  const start = useCallback(async (refresh = false) => {
    setRunning(true)
    setError(null)
    try {
      const body = { upload_id: uploadId, refresh }
      for (const k of ['start_date', 'end_date', 'channel']) if (filters[k]) body[k] = filters[k]
      setResult(await runInsights(body))
    } catch (e) {
      setError(parseError(e))
    } finally {
      setRunning(false)
    }
  }, [uploadId, filters])

  return (
    <Panel
      title="Ringkasan dan rekomendasi AI"
      action={
        <button
          onClick={() => start(false)}
          disabled={running || loading}
          className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {running ? 'Memproses...' : result ? 'Buat sesuai filter sekarang' : 'Buat ringkasan'}
        </button>
      }
    >
      <div className="space-y-4">
        {running && (
          <div className="flex items-start gap-2 rounded-md bg-brand/5 p-3 text-sm text-brand-dark" aria-live="polite">
            <Spinner className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Menyusun ringkasan dari data dashboard. Biasanya sampai 30 detik, bisa lebih lama kalau layanan AI baru
              bangun. Jangan tutup halaman ini.
            </span>
          </div>
        )}

        <ErrorBox error={error} onRetry={running ? undefined : () => start(false)} />

        {loading && !result && (
          <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="h-4 w-4" /> Memuat ringkasan tersimpan...</div>
        )}

        {!loading && !result && !running && !error && (
          <p className="text-sm text-muted">
            AI akan menulis ringkasan temuan dan langkah awal untuk tim marketing, berdasarkan angka dashboard sesuai
            filter di atas. Jalankan klasifikasi dulu kalau mau hasil model ikut dipakai. Semua angka dihitung oleh
            sistem, bukan ditebak AI.
          </p>
        )}

        {result && <InsightsReport result={result} onRefresh={running ? undefined : () => start(true)} />}
      </div>
    </Panel>
  )
}

function filterText(f) {
  if (!f) return 'semua data'
  const parts = []
  if (f.channel) parts.push(`kanal ${CHANNEL_LABEL[f.channel] || f.channel}`)
  if (f.start_date || f.end_date) parts.push(`tanggal ${f.start_date ? fmtDay(f.start_date) : 'awal'} sampai ${f.end_date ? fmtDay(f.end_date) : 'akhir'}`)
  if (f.classification) parts.push('dengan hasil klasifikasi model')
  return parts.length ? parts.join(', ') : 'semua data'
}

// Dipisah supaya mudah dites: murni menampilkan hasil
export function InsightsReport({ result, onRefresh }) {
  const byAi = result.source === 'gemini'
  return (
    <div className="space-y-5">
      {result.notice && (
        <div role="status" className="rounded-md border border-gold/60 bg-gold/10 p-3 text-sm">{result.notice}</div>
      )}

      <p className="text-sm text-muted">
        {byAi ? `Ditulis oleh AI (${result.model}).` : 'Ringkasan otomatis dari data, tanpa AI.'}{' '}
        Filter: {filterText(result.filters)}.
        {result.from_db && result.saved_at && ` Hasil tersimpan ${fmtDateTime(result.saved_at)}.`}
        {result.validation?.passed && ' Semua angka di narasi sudah dicocokkan dengan data.'}
        {result.from_db && onRefresh && (
          <> <button onClick={onRefresh} className="font-medium text-brand hover:underline">Minta versi baru</button></>
        )}
      </p>

      <p className="text-base leading-relaxed">{result.summary}</p>

      {result.key_findings?.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Temuan utama</h3>
          <ul className="space-y-2 text-sm">
            {result.key_findings.map((f, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                <span>
                  {f.text}{' '}
                  <span className="text-xs text-muted">(sumber: {f.fact_ids.join(', ')})</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.recommendations?.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Rekomendasi langkah awal</h3>
          <ol className="space-y-3">
            {result.recommendations.map((r, i) => {
              const [label, cls] = PRIORITY[r.priority] || [r.priority, 'bg-line text-ink']
              return (
                <li key={i} className="rounded-lg border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold">{r.action}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>
                  </div>
                  <p className="mt-1 text-muted">
                    {r.rationale} <span className="text-xs">(sumber: {r.fact_ids.join(', ')})</span>
                  </p>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {result.caveats?.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Perlu diingat</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {result.caveats.map((c, i) => <li key={i}>{c}</li>)}
          </ul>
        </div>
      )}

      {result.facts?.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-brand">Lihat sumber angka ({result.facts.length} fakta)</summary>
          <ul className="mt-2 space-y-1 text-muted">
            {result.facts.map((f) => (
              <li key={f.id}><span className="font-medium text-ink">{f.id}</span> {f.text}</li>
            ))}
          </ul>
        </details>
      )}

      {result.disclaimer && <p className="text-xs text-muted">{result.disclaimer}</p>}
    </div>
  )
}
