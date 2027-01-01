# Persiapan Supabase

## Status saat ini

Repository menggunakan Next.js 16 App Router dan TypeScript. Audit repository menemukan empat halaman laporan kategori dan rekap donatur yang bersumber dari data ilustrasi, halaman masuk yang sebelumnya belum memiliki autentikasi, serta tidak menemukan Supabase client, migrasi, schema, tabel, atau kebijakan RLS. Environment yang tersedia saat audit juga tidak memuat variabel Supabase. Ini adalah audit kode lokal; keadaan project Supabase remote belum dapat diperiksa.

Fondasi kode ini belum terhubung ke project Supabase. Migrasi di `supabase/migrations/202610050001_report_management_foundation.sql` adalah rancangan untuk ditinjau, bukan bukti bahwa tabel atau RLS sudah diterapkan. Tidak ada dashboard admin atau fitur pengelolaan laporan pada tahap ini.

## Konfigurasi aplikasi

1. Buat environment lokal dari `.env.example` dan isi `NEXT_PUBLIC_SUPABASE_URL` serta `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari project Supabase yang disetujui.
2. Tambahkan kedua variabel tersebut melalui pengaturan environment deployment. Anon/publishable key memang dipakai oleh browser dan hanya aman bersama RLS yang benar.
3. Jangan menambahkan `service_role` key atau password ke source code, `.env.example`, maupun variabel `NEXT_PUBLIC_*`. Repository tidak memakai service-role key.
4. Pastikan `.env.local` tetap tidak dilacak oleh Git.

`lib/supabase/browser.ts` membuat browser client; `lib/supabase/server.ts` membuat server client dengan cookie Next.js. `proxy.ts` memperbarui sesi Supabase saat request berjalan. Pemeriksaan `getAdminUser()` dan `requireAdmin()` menggunakan `auth.getUser()` di server lalu memanggil RPC `is_admin`; setiap Server Action/API yang mengelola data nantinya tetap harus memanggil pemeriksaan ini dan mengandalkan RLS di database.

Halaman `/masuk` kini mengirim kredensial melalui Server Action ke Supabase Auth. Tidak ada registrasi publik. `signOutAdmin()` sudah disediakan untuk alur logout yang akan dipakai UI admin berikutnya. Penggunaan simultan di beberapa perangkat mengikuti kebijakan sesi Supabase Auth project; kode ini tidak mematikan sesi perangkat lain.

## Audit dan penerapan migrasi

Sebelum menjalankan migrasi apa pun, gunakan SQL Editor/metadata project remote untuk mencatat tabel, kolom, foreign key, indeks, view, trigger, dan kebijakan yang sudah ada; pastikan juga project dan environment yang dipilih benar. Repository tidak memiliki koneksi remote sehingga audit tersebut belum dapat dilakukan dari sini.

Migrasi sengaja berhenti dengan exception bila salah satu nama tabel target sudah ada. Jangan hapus kondisi tersebut untuk memaksa migrasi berjalan. Bandingkan schema existing dengan rancangan, lalu buat migrasi lanjutan yang hanya menambahkan bagian yang disetujui. Migrasi ini tidak menjalankan `DROP`, `TRUNCATE`, reset, atau koneksi database otomatis. Terapkan hanya setelah schema ditinjau, di project staging terlebih dahulu, dan setelah backup/snapshot yang sesuai.

Tabel yang diusulkan:

- `admin_users`: pemetaan `auth.users.id` ke satu atau lebih akun Admin aktif.
- `report_categories`: empat kategori laporan tetap.
- `reports`: draft/published per kategori dan periode bulanan.
- `report_books`: satu buku saldo per laporan, dengan tautan ke buku periode sebelumnya.
- `report_transactions`: pemasukan/pengeluaran; tidak mempunyai kolom nama, email, nomor telepon, alamat, atau data pribadi donatur. Role publik hanya mendapat kolom `public_description`, bukan deskripsi/internal reference.
- `report_allocations`: rincian alokasi dana tambahan; bukan transaksi ledger dan tidak dijumlahkan lagi ke total pemasukan/pengeluaran.
- `report_files`: metadata file dan visibilitas; objek Storage dan kebijakan `storage.objects` belum disiapkan.
- `report_mwc`: ringkasan per MWC pada sebuah laporan, dengan saldo penutup terhitung dan tautan saldo periode MWC sebelumnya.
- `import_batches`: hash file, status, dan hitungan validasi untuk mencegah batch file identik.

Foreign key membatasi penghapusan data yang masih direferensikan. Indeks disiapkan untuk pencarian kategori/status/periode, daftar transaksi, lampiran, serta batch impor. UUID dibuat di database. Kategori yang dimasukkan pada migrasi hanya empat definisi kategori resmi, bukan data transaksi demonstrasi.

Saldo buku dihitung dari `opening_balance + income - expense` oleh view `report_book_balances`. Trigger menolak pembukuan periode berikutnya jika kategori, urutan periode, atau saldo awal tidak cocok dengan saldo akhir buku sebelumnya, dan menolak perubahan transaksi yang membuat saldo periode berikutnya tidak cocok. Periode/kategori laporan tidak dapat diubah setelah buku dibuat; transaksi dan alokasi harus berada di dalam tanggal laporan. Saldo ringkasan tiap MWC juga membawa saldo periode sebelumnya dan menjaga konsistensi saat diperbarui. Perubahan keuangan lintas periode harus dilakukan sebagai satu operasi transaksi database setelah aturan bisnis ditinjau.

## Autentikasi Admin dan RLS

Setelah migration ditinjau dan diterapkan secara manual:

1. Buat atau gunakan akun Admin yang sudah disiapkan di Supabase Auth; nonaktifkan sign-up publik di konfigurasi Auth project.
2. Dari jalur administrasi database yang tepercaya, masukkan `auth.users.id` akun tersebut ke `public.admin_users` dan pastikan `is_active = true`. Jangan memberi role Admin lewat input browser.
3. Uji login, logout, sesi refresh, akun non-admin, serta penggunaan akun yang sama pada perangkat berbeda di environment staging.
4. Verifikasi kebijakan memakai role `anon`, `authenticated` non-admin, dan Admin: publik hanya boleh membaca laporan berstatus `published`; seluruh insert/update/delete memerlukan fungsi `public.is_admin()`; draft harus tidak terlihat untuk anon; `admin_users` dan `import_batches` hanya boleh diakses Admin.
5. Pastikan data transaksi yang boleh tampil publik memang sudah disetujui untuk publikasi. Schema awal sengaja tidak memiliki kolom PII donor, dan role publik hanya menerima `public_description`. Saat mengimpor, isi `external_ref` dengan fingerprint deterministik tiap baris dan `content_hash` dengan hash file; constraint menolak referensi baris atau file identik dalam buku yang sama.

Migration mengaktifkan RLS pada semua sembilan tabel. Policy Admin memakai fungsi `public.is_admin()` yang berjalan `SECURITY DEFINER` dengan `search_path` kosong. Policy baca publik mensyaratkan laporan terkait berstatus `published`, kecuali kategori aktif yang merupakan daftar referensi publik. `admin_users` hanya dapat dibaca Admin melalui aplikasi; tidak ada policy insert/update/delete untuk pengelolaan akun lewat aplikasi, sehingga akun Admin harus diprovisikan melalui jalur database tepercaya.

Role non-admin hanya mendapat kolom transaksi yang disetujui publik; deskripsi internal, fingerprint impor, dan identitas pembuat tidak diberikan lewat `SELECT` tabel. Admin membaca data penuh melalui RPC `admin_report_transactions`, yang memeriksa `is_admin()` server/database-side. Jangan menambahkan PII donor ke tabel ledger ini. `report_files` hanya mencakup metadata; sebelum unggahan diaktifkan, siapkan bucket privat dan kebijakan Storage terpisah, jangan jadikan bucket publik untuk file internal.

## Hal yang belum dilakukan / belum diverifikasi

- Belum ada koneksi ke Supabase remote, pemeriksaan schema remote, atau penerapan migrasi.
- Belum ada pengujian live untuk Auth, RLS, trigger, policy, atau saldo terhadap database nyata.
- Belum ada akun Admin yang dibuat atau dimasukkan ke `admin_users`.
- Belum ada endpoint CRUD, dashboard admin, proses impor, unggah file, atau UI logout.
- Migration adalah rancangan awal dan wajib dibandingkan dengan schema organisasi sebelum dipakai; jangan anggap nama tabel yang tidak ada di repository sebagai bukti bahwa tabel tidak ada di Supabase.
