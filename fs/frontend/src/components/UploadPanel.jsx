import { useRef, useState } from 'react'
import { uploadCsv, parseError } from '../lib/api'
import { Panel, Spinner, ErrorBox } from './ui'

const MAX_BYTES = 50 * 1024 * 1024

export default function UploadPanel({ onUploaded }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | uploading | processing
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)

  const busy = phase !== 'idle'

  const pick = (f) => {
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.csv')) {
      setFile(null)
      setError({ message: 'Hanya file .csv yang bisa diunggah.' })
      return
    }
    if (f.size > MAX_BYTES) {
      setFile(null)
      setError({ message: 'Ukuran file maksimal 50 MB.' })
      return
    }
    setError(null)
    setFile(f)
  }

  const submit = async () => {
    setPhase('uploading')
    setProgress(0)
    setError(null)
    try {
      const data = await uploadCsv(file, (e) => {
        if (!e.total) return
        const p = Math.round((e.loaded * 100) / e.total)
        setProgress(p)
        if (p >= 100) setPhase('processing')
      })
      onUploaded(data.upload_id)
    } catch (err) {
      setError(parseError(err))
      setPhase('idle')
    }
  }

  return (
    <Panel title="Unggah laporan marketing">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (!busy) pick(e.dataTransfer.files?.[0]) }}
        className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-10 text-center transition-colors ${
          dragging ? 'border-brand bg-brand/5' : 'border-line'
        }`}
      >
        <p className="font-medium">{file ? file.name : 'Tarik file CSV ke sini'}</p>
        <p className="text-sm text-muted">
          {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'atau pilih dari komputer. Maksimal 50 MB.'}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="mt-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium hover:bg-paper disabled:opacity-50"
        >
          {file ? 'Ganti file' : 'Pilih file'}
        </button>
        <input ref={inputRef} type="file" accept=".csv" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      {busy && (
        <div className="mt-4 text-sm" aria-live="polite">
          <div className="flex items-center gap-2 text-brand-dark">
            <Spinner className="h-4 w-4" />
            {phase === 'uploading'
              ? `Mengunggah file... ${progress}%`
              : 'Server sedang memeriksa dan menyimpan data. File besar bisa sampai 30 detik, jangan tutup halaman ini.'}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
            <div
              className={`h-full bg-brand transition-all ${phase === 'processing' ? 'animate-pulse' : ''}`}
              style={{ width: `${phase === 'processing' ? 100 : progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-4">
        <ErrorBox error={error} />
      </div>

      <button
        type="button"
        disabled={!file || busy}
        onClick={submit}
        className="mt-4 w-full rounded-md bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
      >
        Unggah dan analisis
      </button>

      <p className="mt-3 text-xs text-muted">
        Kolom wajib: record_id, date (YYYY-MM-DD), marketing_channel, campaign_spend_idr, video_views, orders, gmv_idr.
        Kalau ada satu baris yang tidak valid, seluruh file ditolak.
      </p>
    </Panel>
  )
}
