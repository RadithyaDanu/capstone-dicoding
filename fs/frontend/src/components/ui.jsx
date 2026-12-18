export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function Panel({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-lg border border-line bg-white ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  return (
    <div role="alert" className="rounded-lg border border-rose/40 bg-rose/5 p-4 text-sm">
      <p className="font-semibold text-rose">{error.message}</p>
      {error.details?.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
          {error.details.map((d, i) => (
            <li key={i}>
              Baris {d.baris}: {Array.isArray(d.pesan) ? d.pesan.join(', ') : d.pesan}
            </li>
          ))}
        </ul>
      )}
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-md border border-rose/50 px-3 py-1.5 font-medium text-rose hover:bg-rose/10">
          Coba lagi
        </button>
      )}
    </div>
  )
}
