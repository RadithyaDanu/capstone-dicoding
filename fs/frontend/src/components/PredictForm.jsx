import { useMemo, useState } from 'react'
import { predictContent, parseError } from '../lib/api'
import { CATEGORIES, FIELD_LABELS, NUMBER_FIELDS, PRESETS } from '../lib/options'
import { TIER_COLOR } from '../lib/format'
import { ErrorBox, Panel, Spinner } from './ui'

const TIERS = ['High', 'Medium', 'Low']
const toForm = (rec) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, String(v)]))
const pct = (x) => (x * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%'

const inputCls = 'w-full rounded-md border border-line bg-white px-2 py-1.5'

export default function PredictForm() {
  const [values, setValues] = useState(() => toForm(PRESETS.Low))
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }))
    setResult(null)
  }
  const usePreset = (key) => {
    setValues(toForm(PRESETS[key]))
    setResult(null)
    setError(null)
  }

  // Ditampilkan sebagai info saja: perhitungan sebenarnya dilakukan oleh layanan model
  const viewsPerFollower = useMemo(() => {
    const views = Number(values.video_views)
    const followers = Number(values.creator_followers)
    if (!Number.isFinite(views) || !Number.isFinite(followers)) return null
    return views / Math.max(followers, 1)
  }, [values.video_views, values.creator_followers])

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const body = {}
      Object.keys(CATEGORIES).forEach((k) => { body[k] = values[k] })
      NUMBER_FIELDS.forEach((f) => { body[f.name] = Number(values[f.name]) })
      setResult(await predictContent(body))
    } catch (err) {
      setError(parseError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel
      title="Coba prediksi satu konten"
      action={
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <span className="mr-1 text-muted">Isi contoh:</span>
          {[['Low', 'Rendah'], ['Medium', 'Sedang'], ['High', 'Tinggi']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => usePreset(key)}
              className="rounded-md border border-line px-2.5 py-1 font-medium hover:bg-paper"
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(CATEGORIES).map(([name, options]) => (
            <label key={name} className="text-sm">
              <span className="mb-1 block text-muted">{FIELD_LABELS[name]}</span>
              <select value={values[name]} onChange={set(name)} className={inputCls} required>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          ))}
          {NUMBER_FIELDS.map((f) => (
            <label key={f.name} className="text-sm">
              <span className="mb-1 block text-muted">{FIELD_LABELS[f.name]}</span>
              <input
                type="number"
                inputMode="decimal"
                value={values[f.name]}
                onChange={set(f.name)}
                min={f.min}
                max={f.max}
                step={f.step}
                className={inputCls}
                required
              />
            </label>
          ))}
        </div>

        <p className="text-sm text-muted">
          Views per follower
          {viewsPerFollower == null ? ': -' : `: ${viewsPerFollower.toLocaleString('id-ID', { maximumFractionDigits: 2 })}`}
          {' '}(dihitung otomatis dari views video dan followers, tidak perlu diisi).
        </p>

        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? 'Memproses...' : 'Prediksi performa'}
        </button>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-brand-dark" aria-live="polite">
            <Spinner className="h-4 w-4" /> Menghubungi layanan model. Kalau baru bangun bisa sampai 1 menit.
          </div>
        )}
        <ErrorBox error={error} />
        {result && <PredictResult result={result} />}
      </form>
    </Panel>
  )
}

export function PredictResult({ result }) {
  return (
    <div className="space-y-3 rounded-lg border border-line p-4" aria-live="polite">
      <div className="flex flex-wrap items-baseline gap-3">
        <span
          className="rounded-md px-3 py-1 text-lg font-bold text-white"
          style={{ background: TIER_COLOR[result.label] }}
        >
          {result.label} Performance
        </span>
        <span className="text-sm text-muted">keyakinan model {pct(result.confidence)}</span>
      </div>
      <ul className="space-y-1.5 text-sm">
        {TIERS.map((t) => (
          <li key={t} className="flex items-center gap-3">
            <span className="w-16 text-muted">{t}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
              <span className="block h-full" style={{ width: `${(result.probabilities[t] || 0) * 100}%`, background: TIER_COLOR[t] }} />
            </span>
            <span className="w-14 text-right">{pct(result.probabilities[t] || 0)}</span>
          </li>
        ))}
      </ul>
      {result.warnings?.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-rose">
          {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
        </ul>
      )}
      <p className="text-xs text-muted">
        Ini perkiraan model berdasarkan pola di data latih (data sintetis), bukan jaminan hasil penjualan.
      </p>
    </div>
  )
}
