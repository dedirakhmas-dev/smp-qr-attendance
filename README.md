# SMP QR Attendance – Frontend Vercel

Frontend ini dikonversi dari `Index.html`, `Styles.html`, dan `Scripts.html` pada `merged_file2.txt`.

## Isi
- `index.html`: halaman utama statis.
- `css/styles.css`: CSS hasil ekstraksi Styles.html.
- `js/app.js`: JavaScript aplikasi lama, tetap mempertahankan pemanggilan `google.script.run`.
- `js/bridge-client.js`: kompatibilitas `google.script.run` melalui iframe Bridge.
- `js/config.js`: URL Bridge yang perlu diisi.
- `Bridge.html`: halaman Bridge untuk ditambahkan ke proyek Apps Script.

## Penting sebelum deploy
1. Isi `BRIDGE_URL` pada `js/config.js` dengan URL Web App Apps Script yang sudah dideploy, format `https://script.google.com/macros/s/DEPLOYMENT_ID/exec?bridge=1`.
2. Tambahkan `Bridge.html` ke proyek Apps Script.
3. Pada `doGet(e)` Apps Script yang sudah ada, tambahkan routing parameter `bridge=1` untuk menyajikan `Bridge.html` dan gunakan `XFrameOptionsMode.ALLOWALL` khusus halaman Bridge.
4. Deploy ulang Web App Apps Script dengan akses yang sesuai.
5. Deploy repository ini ke Vercel.

## Daftar metode backend yang dipanggil frontend
- `activateSchool`
- `createInitialAdmin`
- `deleteAttendanceSchedule`
- `deleteAttendanceType`
- `deleteMasterData`
- `generateMissingQrForStudents`
- `generateQrForStudent`
- `getAttendanceSettings`
- `getAuthSetupState`
- `getBootstrapState`
- `getCurrentUser`
- `getDashboardAnalytics`
- `getDashboardData`
- `getDatabaseStatus`
- `getMasterData`
- `getQrPrintData`
- `getQrStudentList`
- `getRecentAttendanceScans`
- `getScannerBootstrap`
- `initializeDatabase`
- `loginUser`
- `logoutUser`
- `recordQrAttendance`
- `revokeQrForStudent`
- `saveAttendanceSchedule`
- `saveAttendanceType`
- `saveMasterData`

## Pengamanan Bridge

Sebelum deploy, buka `Bridge.html` pada project Apps Script dan ganti
`https://NAMA-PROYEK-ANDA.vercel.app` di `TRUSTED_PARENT_ORIGINS` dengan
origin Vercel produksi yang tepat. Jangan gunakan wildcard `*.vercel.app`.
Di `js/config.js`, isi `BRIDGE_URL` dengan URL Web App Apps Script yang
berakhiran `/exec?bridge=1`.
