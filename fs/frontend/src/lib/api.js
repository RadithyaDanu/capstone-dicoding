import axios from 'axios'

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1'

const api = axios.create({ baseURL: BASE_URL, timeout: 30000 })

export const getUploads = () => api.get('/uploads').then((r) => r.data.data)

export const getUpload = (id) => api.get(`/uploads/${id}`).then((r) => r.data.data)

// Upload file besar bisa ~30 detik di server, jadi timeout dibuat 120 detik (sesuai API.md)
export const uploadCsv = (file, onUploadProgress) => {
  const form = new FormData()
  form.append('file', file)
  return api.post('/uploads', form, { timeout: 120000, onUploadProgress }).then((r) => r.data.data)
}

// Klasifikasi performa konten lewat model (backend meneruskan ke layanan FastAPI).
// Timeout panjang karena layanan model gratisan bisa perlu "bangun" dulu.
export const runClassification = (body) =>
  api.post('/classify', body, { timeout: 180000 }).then((r) => r.data.data)

// Prediksi satu konten dari form manual (views_per_follower dihitung model, jangan dikirim)
export const predictContent = (body) =>
  api.post('/classify/predict', body, { timeout: 120000 }).then((r) => r.data.data)

// Ringkasan + rekomendasi Gen AI. Timeout panjang karena model AI bisa lambat atau layanan baru bangun.
export const runInsights = (body) =>
  api.post('/insights', body, { timeout: 180000 }).then((r) => r.data.data)

export const getInsights = (uploadId) =>
  api.get('/insights', { params: { upload_id: uploadId } }).then((r) => r.data.data)

export const getClassification = (uploadId) =>
  api.get('/classify', { params: { upload_id: uploadId } }).then((r) => r.data.data)

export const getDashboard = (params) => api.get('/dashboard', { params }).then((r) => r.data.data)

// Ubah error axios jadi bentuk yang gampang ditampilkan
export function parseError(err) {
  if (err.response) {
    const d = err.response.data && typeof err.response.data === 'object' ? err.response.data : {}
    return {
      message: d.message || `Terjadi kesalahan di server (HTTP ${err.response.status}).`,
      code: d.code,
      details: d.errors,
    }
  }
  if (err.code === 'ECONNABORTED') {
    return { message: 'Permintaan terlalu lama. Coba lagi sebentar.' }
  }
  return {
    message:
      'Server tidak bisa dihubungi. Kalau server baru dibuka, layanan gratis biasanya butuh 30-60 detik untuk bangun. Coba lagi sebentar.',
  }
}
