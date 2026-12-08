# Setup Login & Daftar ZYANXAN AM TOOLS

Paket ini mengubah alur dari Anonymous Sign-In menjadi akun permanen Username + Password.
Email yang dimasukkan saat daftar dipakai untuk verifikasi dan pemulihan; pengguna tetap login memakai username.

## 1. Backup dan konfigurasi Supabase

1. Backup database Supabase sebelum migrasi.
2. Buka Supabase Dashboard → SQL Editor.
3. Jalankan seluruh file `supabase-zyanxan-am-tools.sql` (termasuk bagian AUTH MIGRATION di bagian paling bawah).
4. Di Authentication → Providers → Email, aktifkan Email provider dan atur konfirmasi email sesuai kebutuhan. Direkomendasikan tetap aktif.
5. Di Authentication → URL Configuration, masukkan domain website Vercel pada Site URL dan Redirect URLs. Tambahkan URL preview yang benar-benar digunakan bila perlu.
6. Di Project Settings → API, salin `service_role` key untuk langkah Vercel berikutnya. Jangan pernah menaruh key ini di file frontend atau membagikannya.

## 2. Environment Variables Vercel

Tambahkan / pastikan variabel berikut pada Project → Settings → Environment Variables:

- `SUPABASE_URL` = URL project Supabase.
- `SUPABASE_ANON_KEY` = publishable/anon key Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` = service_role key Supabase (server-only).
- Pertahankan variabel GenCipta dan Supabase yang digunakan website.

Setelah menyimpan variabel, lakukan Redeploy agar fungsi API membaca konfigurasi baru.

## 3. Konfigurasi frontend

Pada `supabase-config.js`, isi URL Supabase dan publishable/anon key yang sama. Jangan gunakan service_role key di file ini.

## 4. Akun OWNER lama

Jika OWNER lama dibuat memakai Anonymous Sign-In, akun anonim tersebut tidak otomatis menjadi akun username/password. Jangan hapus akun lama sebelum mencatat UUID dan memastikan backup tersedia.

1. Jalankan SQL berikut untuk memeriksa username dan role yang ada:

```sql
select p.id, p.username, r.role
from public.profiles p
left join public.user_roles r on r.user_id = p.id
order by p.created_at;
```

2. Jika username `Zyan` masih dipakai profil anonim lama, ubah username profil lama sebelum mendaftar akun baru:

```sql
update public.profiles
set username = 'zyan_legacy'
where username = 'Zyan';
```

3. Buka website, pilih DAFTAR, buat akun baru dengan username `Zyan`, email pemulihan yang aktif, dan password kuat. Verifikasi email jika diminta, lalu login.
4. Setelah akun baru berhasil dibuat, jalankan:

```sql
begin;
update public.user_roles set role = 'USER' where role = 'OWNER';
update public.user_roles
set role = 'OWNER'
where user_id = (select id from public.profiles where lower(username) = 'zyan');
commit;
```

Pastikan query kedua mengubah tepat satu baris. Jangan menjalankan langkah ini sebelum akun Zyan baru terdaftar dan dapat login.

## 5. Uji sebelum dipakai

- Daftar akun uji dengan email yang dapat diakses.
- Verifikasi email bila fitur konfirmasi aktif.
- Login memakai username dan password (bukan email).
- Tutup dan buka browser untuk menguji sesi tersimpan.
- Uji lupa password dan buka tautan dari email pada domain Vercel.
- Pastikan dashboard tidak tampil sebelum login.
- Pastikan GenCipta dan fitur lain berjalan setelah login.

## Catatan keamanan

Endpoint username-login dan forgot-password menggunakan `SUPABASE_SERVICE_ROLE_KEY` hanya di sisi server untuk mencari email akun. Lookup table tidak dapat dibaca oleh anon/authenticated. Jangan pernah menyalin service_role key ke `supabase-config.js`, `app.js`, atau repository publik. Batasi akses dashboard Supabase dan aktifkan proteksi email/rate limit yang tersedia pada project.
