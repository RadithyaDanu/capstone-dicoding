import { useCallback, useEffect, useState } from 'react'
import { getUploads, parseError } from '../lib/api'
import { fmtDateTime, fmtNum } from '../lib/format'
import { Panel, Spinner, ErrorBox } from './ui'

export default function HistoryList({ onSelect }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(() => {
    setError(null)
    setItems(null)
    getUploads().then(setItems).catch((e) => setError(parseError(e)))
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <Panel title="Riwayat unggahan">
      {error && <ErrorBox error={error} onRetry={load} />}
      {!error && items === null && (
        <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="h-4 w-4" /> Memuat riwayat...</div>
      )}
      {items?.length === 0 && (
        <p className="text-sm text-muted">Belum ada data. Unggah laporan pertama lu di sebelah untuk mulai melihat dashboard.</p>
      )}
      {items?.length > 0 && (
        <ul className="divide-y divide-line">
          {items.map((u) => (
            <li key={u.id}>
              <button
                onClick={() => onSelect(u.id)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-paper"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{u.filename}</span>
                  <span className="text-xs text-muted">{fmtDateTime(u.created_at)}</span>
                </span>
                <span className="shrink-0 text-sm text-muted">{fmtNum(u.row_count)} baris</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
