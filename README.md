# ZYANXAN AM TOOLS

Website tools dengan autentikasi Supabase dan integrasi GenCipta API.

## Fitur utama
- AM Premium / Alight Motion: GenCipta AM Generator (kirim email verifikasi dan verifikasi tautan/OOB code).
- AI Chat: GenCipta Groq AI.
- CapCut: fitur akun dan pencarian template melalui GenCipta.
- Converter: konversi gambar dan halaman PDF melalui GenCipta.
- Dashboard, chat, profil, role OWNER/PREMIUM, dan pengaturan website menggunakan Supabase.

## Environment Variables Vercel
Tambahkan variabel berikut di Vercel → Project → Settings → Environment Variables:

| Variable | Keterangan |
|---|---|
| `GENCIPTA_API_KEY` | API key GenCipta untuk AM Generator, AI, CapCut, dan Converter |
| `GENCIPTA_AI_MODEL` | Opsional; model AI, default `llama-3.3-70b-versatile` |
| `SUPABASE_URL` | Project URL Supabase |
| `SUPABASE_ANON_KEY` | Publishable/anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Hanya jika fitur autentikasi server yang memerlukannya aktif |

Jangan memasukkan API key GenCipta atau Supabase service role ke frontend (`app.js`, `index.html`, atau `supabase-config.js`). Setelah mengubah Environment Variables, lakukan Redeploy.

## AM Premium / Alight Motion — GenCipta
Website menggunakan satu alur GenCipta:
- Kirim email verifikasi: `POST https://gateway.gencipta.com/api/am-generator/send-link`
- Verifikasi tautan/kode: `POST https://gateway.gencipta.com/api/am-generator/verify-link`

Kedua request diteruskan dari server Vercel melalui `POST /api/gencipta` dengan action `am-send` dan `am-verify`. Payload kirim berisi `email`; payload verifikasi berisi `email` dan `link`. Backend mengirim API key melalui header `Authorization: Bearer ...`. API key tidak dikirim ke browser.

Dokumentasi verifikasi: https://api.gencipta.com/id/docs/am-generator?api=am-generator-verify-link

## GenCipta API lainnya
- AI: `GET https://gateway.gencipta.com/api/ai/groq`.
- CapCut: endpoint GenCipta untuk pengiriman kode, registrasi/login, akun, dan pencarian/detail template.
- Converter: endpoint GenCipta untuk konversi gambar dan PDF.

Semua permintaan GenCipta dipanggil dari serverless functions agar API key tetap berada di server. Fitur yang menggunakan API pihak ketiga tunduk pada kuota dan kebijakan penyedia.

## Supabase
Isi `supabase-config.js` dengan Project URL dan publishable/anon key. Jangan gunakan `service_role` key di frontend. Pastikan tabel, policy, dan fungsi SQL yang digunakan website sudah diterapkan pada project Supabase. Untuk konfigurasi role OWNER dan fitur akun, ikuti skema pada `supabase-zyanxan-am-tools.sql` dan `AUTH-SETUP.md`.

## Deploy ke Vercel
1. Ekstrak seluruh isi ZIP ke root repository.
2. Hubungkan repository ke Vercel.
3. Atur Environment Variables yang dibutuhkan.
4. Pastikan konfigurasi Supabase sudah benar.
5. Redeploy, lalu uji login, AM Generator, AI, CapCut, dan Converter.

## Catatan
- Ketersediaan fitur GenCipta bergantung pada status layanan, kuota, autentikasi, dan format request yang ditetapkan GenCipta.
- Pemeriksaan sintaks dan struktur ZIP bukan pengganti pengujian langsung menggunakan API key aktif.
