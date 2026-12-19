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
