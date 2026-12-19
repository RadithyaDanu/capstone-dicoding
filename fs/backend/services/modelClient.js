class ModelError extends Error {
  constructor(code, message, httpStatus = 502) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const baseUrl = () => (process.env.MODEL_API_URL || '').replace(/\/+$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, { method = 'GET', body, timeoutMs = 60000 } = {}) {
  const base = baseUrl();
  if (!base) {
    throw new ModelError('MODEL_NOT_CONFIGURED', 'Layanan model belum dikonfigurasi (MODEL_API_URL kosong di server).', 503);
  }

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.MODEL_API_KEY) headers['X-API-Key'] = process.env.MODEL_API_KEY;

  let res;
  try {
    res = await fetch(base + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    throw new ModelError(
      'MODEL_UNAVAILABLE',
      timedOut
        ? 'Layanan model terlalu lama merespons. Coba lagi sebentar.'
        : 'Layanan model tidak bisa dihubungi. Kalau baru dibuka, layanan gratis butuh waktu untuk bangun. Coba lagi 1 menit lagi.',
      503,
    );
  }

  if (res.status === 401) {
    throw new ModelError('MODEL_AUTH_FAILED', 'API key layanan model ditolak. Cek MODEL_API_KEY di server.', 502);
  }
  if (res.status === 404) {
    throw new ModelError('MODEL_ENDPOINT_NOT_FOUND', 'Layanan model belum punya fitur ini (kemungkinan masih versi lama). Minta Toriq men-deploy versi terbarunya.', 502);
  }
  if (res.status === 422) {
    let detail = '';
    try {
      const j = await res.json();
      const first = Array.isArray(j.detail) ? j.detail[0] : null;
      if (first) detail = ` (${first.loc.join('.')}: ${first.msg})`;
    } catch { /* abaikan */ }
    throw new ModelError('MODEL_REJECTED_INPUT', `Layanan model menolak data yang dikirim${detail}.`, 502);
  }
  if (!res.ok) {
    throw new ModelError('MODEL_ERROR', `Layanan model mengembalikan error (HTTP ${res.status}).`, 502);
  }

  try {
    return await res.json();
  } catch {
    throw new ModelError('MODEL_ERROR', 'Respons layanan model tidak valid (bukan JSON).', 502);
  }
}

// Bangunkan layanan model (free-tier bisa tidur). Coba sampai 3 kali.
async function warmUp() {
  let lastErr;
  for (let i = 0; i < 3; i += 1) {
    try {
      return await call('/health', { timeoutMs: 30000 });
    } catch (err) {
      lastErr = err;
      if (err.code !== 'MODEL_UNAVAILABLE' && err.code !== 'MODEL_ERROR') throw err;
      if (i < 2) await sleep(3000);
    }
  }
  throw lastErr;
}

const predictOne = (record) => call('/predict', { method: 'POST', body: record, timeoutMs: 60000 });

// Ringkasan + rekomendasi Gen AI. Timeout panjang: Gemini bisa lambat, dan layanan model punya fallback sendiri.
const insights = (payload) => call('/insights', { method: 'POST', body: payload, timeoutMs: 90000 });

const predictBatch = (records) => call('/predict/batch', { method: 'POST', body: { records }, timeoutMs: 60000 });

module.exports = { ModelError, warmUp, predictOne, predictBatch, insights };
