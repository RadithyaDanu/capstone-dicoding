import { useEffect, useState } from 'react'
import UploadPanel from './components/UploadPanel'
import HistoryList from './components/HistoryList'
import Dashboard from './components/Dashboard'

const idFromHash = () => Number(window.location.hash.replace('#', '')) || null

export default function App() {
  const [uploadId, setUploadId] = useState(idFromHash)

  // Simpan upload yang dibuka di URL (#id) supaya refresh halaman tidak balik ke awal
  useEffect(() => {
    window.location.hash = uploadId ? String(uploadId) : ''
  }, [uploadId])

  useEffect(() => {
    const onHash = () => setUploadId(idFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl items-baseline gap-3 px-4 py-4 sm:px-6">
          <button onClick={() => setUploadId(null)} className="text-lg font-bold text-brand-dark">
            Firaza Analytics
          </button>
          <span className="hidden text-sm text-muted sm:inline">Dashboard marketing TikTok Shop</span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {uploadId ? (
          <Dashboard key={uploadId} uploadId={uploadId} onBack={() => setUploadId(null)} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <UploadPanel onUploaded={setUploadId} />
            <HistoryList onSelect={setUploadId} />
          </div>
        )}
      </main>
    </div>
  )
}
