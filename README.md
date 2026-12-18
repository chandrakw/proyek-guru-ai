# Guru AI Ku — Proyek Guru AI

Aplikasi web gratis untuk guru dan siswa, dibantu AI Gemini:

1. **Pecahkan Soal** — foto soal Matematika & Fisika, dijawab langkah demi langkah.
2. **Buat Rangkuman** — foto halaman buku, diambil intisarinya.
3. **Alat Bahasa Inggris** — foto teks Inggris, diterjemahkan dan dijelaskan.
4. **Buat Soal & Materi Ajar** — isi mapel, kelas, topik, jumlah soal; keluar ringkasan materi, soal latihan, kunci jawaban, dan pembahasan. Hasil bisa disalin, diunduh (.md), atau dicetak/PDF.

## Cara menjalankan di Netlify

1. Hubungkan repo ini ke situs Netlify (atau deploy folder ini).
2. Di Netlify buka **Site settings > Environment variables**, tambahkan:
   - `GEMINI_API_KEY` = API key dari [Google AI Studio](https://aistudio.google.com/apikey) (gratis).
   - Opsional: `GEMINI_MODEL` bila ingin mengganti model (bawaan `gemini-3.5-flash-lite`).
3. Deploy ulang. Selesai.

API key hanya dibaca fungsi server `netlify/functions/gemini.js` dari environment
variable — key tidak pernah ada di kode, repo, atau browser pengguna.

## Riwayat

- Juni 2025: versi pertama (satu `index.html`, model captioning Hugging Face)
  di-deploy lewat Netlify Drop. Endpoint model lamanya mati sehingga fitur AI
  berhenti bekerja ("Gagal menghubungi AI: Failed to fetch").
- Desember 2026: dibangun ulang dengan Gemini, ditambah fitur Pembuat Soal &
  Materi Ajar, kode disimpan di repo ini agar tidak hilang lagi.
