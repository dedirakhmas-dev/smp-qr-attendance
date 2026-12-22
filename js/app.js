const APP = {
  version: '1.0.0',
  busy: false
};

const APP_VERSION_DISPLAY = '1.0.0';

document.addEventListener('DOMContentLoaded', initApp);

function initApp() {
  google.script.run
    .withSuccessHandler(handleBootstrap)
    .withFailureHandler(handleError)
    .getBootstrapState();
}

function m9BindOnlineResume_() {
  if (window.__M9_ONLINE_BOUND__) return;
  window.__M9_ONLINE_BOUND__ = true;

  window.addEventListener('online', function() {
    if (typeof m9ClearRetryTimer_ === 'function') {
      m9ClearRetryTimer_();
    }

    if (typeof M9_STATE !== 'undefined' && Array.isArray(M9_STATE.queue) && M9_STATE.queue.length > 0) {
      if (typeof showToast === 'function') {
        showToast('Koneksi kembali. Melanjutkan antrean scan QR...', 'info');
      }
      if (typeof m9DrainQueue_ === 'function') {
        m9DrainQueue_();
      }
    } else if (typeof M9_STATE !== 'undefined' && Array.isArray(M9_STATE.failedQueue) && M9_STATE.failedQueue.length > 0) {
      if (typeof m9RenderFailedQueuePanel_ === 'function') {
        m9RenderFailedQueuePanel_();
      }
    }
  });
}

// Panggil di initApp() atau DOMContentLoaded:
m9BindOnlineResume_();

function handleBootstrap(response) {
  if (!response || !response.success) {
    showFatalError(
      response && response.message
        ? response.message
        : 'Gagal memeriksa konfigurasi aplikasi.'
    );
    return;
  }

  if (response.status === 'NOT_ACTIVATED') {
    renderActivation();
    return;
  }

  if (response.status === 'EXPIRED') {
    showExpired(response.school);
    return;
  }

  if (response.status === 'ACTIVATED') {
    google.script.run
      .withSuccessHandler(function(dbStatus) {
        if (
          dbStatus &&
          dbStatus.success &&
          dbStatus.initialized
        ) {
          showDatabaseDashboard();
        } else {
          showWelcome(response.school);
        }
      })
      .withFailureHandler(function() {
        showWelcome(response.school);
      })
      .getDatabaseStatus();

    return;
  }

  showFatalError('Status aplikasi tidak dikenali.');
}

function renderActivation() {
  document.getElementById('app').innerHTML = `
    <main class="app-shell">
      <section class="activation-card">

        <div class="brand-icon">
          <i class="bi bi-qr-code-scan"></i>
        </div>

        <div class="brand-title">
          Aktivasi Sekolah
        </div>

        <div class="brand-subtitle mb-4">
          ${escapeHtml('SMP QR Attendance')}
          <br>School Attendance Management System
        </div>

        <div class="info-box mb-4">
          <i class="bi bi-shield-lock-fill me-1"></i>
          Masukkan identitas sekolah dan serial number
          resmi untuk mengaktifkan aplikasi.
        </div>

        <form id="activationForm">

          <div class="mb-3">
            <label class="form-label">NPSN Sekolah</label>
            <input
              type="text"
              id="npsn"
              class="form-control"
              maxlength="8"
              inputmode="numeric"
              placeholder="Contoh: 12345678"
              required>
          </div>

          <div class="mb-3">
            <label class="form-label">Nama Sekolah</label>
            <input
              type="text"
              id="schoolName"
              class="form-control"
              maxlength="150"
              placeholder="Nama lengkap SMP"
              required>
          </div>

          <div class="mb-4">
            <label class="form-label">Serial Number</label>
            <textarea
              id="licenseKey"
              class="form-control"
              rows="3"
              style="resize:none"
              placeholder="Masukkan serial number lisensi"
              required></textarea>
          </div>

          <div id="activationMessage"></div>

          <button
            type="submit"
            id="btnActivate"
            class="btn-primary-custom">
            <i class="bi bi-shield-check me-2"></i>
            Aktivasi Aplikasi
          </button>

        </form>

        <div class="app-footer">
          SMP QR Attendance v${APP.version}
          <br>School License Protection
        </div>

      </section>
    </main>
  `;

  document.getElementById('activationForm')
    .addEventListener('submit', submitActivation);
}

function submitActivation(event) {
  event.preventDefault();

  const form = document.getElementById('activationForm');
  if (!form) {
    console.error('Form aktivasi tidak ditemukan.');
    return;
  }

  const data = {
    npsn: document.getElementById('npsn').value.trim(),
    schoolName: document.getElementById('schoolName').value.trim(),
    licenseKey: document.getElementById('licenseKey').value.trim()
  };

  if (!data.npsn || !data.schoolName || !data.licenseKey) {
    showActivationMessage('Semua data aktivasi wajib diisi.', true);
    showToast('Semua data aktivasi wajib diisi.', 'error');
    return;
  }

  showActivationMessage('', false);
  setActivationBusy(true);

  google.script.run
    .withSuccessHandler(function(response) {
      setActivationBusy(false);

      if (!response) {
        showActivationMessage('Server tidak memberikan respons.', true);
        showToast('Server tidak memberikan respons.', 'error');
        return;
      }

      if (response.success) {
        showActivationMessage('Lisensi valid. Menyiapkan tampilan...', false);
        showActivationSuccess(response.school);
      } else {
        const msg = response.message || 'Aktivasi gagal.';
        showActivationMessage(msg, true);
        showToast(msg, 'error');
      }
    })
    .withFailureHandler(function(error) {
      setActivationBusy(false);
      console.error('Activation error:', error);

      const msg = error?.message || 'Terjadi kesalahan pada server.';
      showActivationMessage(msg, true);
      showToast(msg, 'error');
    })
    .activateSchool(data);
}

function setActivationBusy(busy) {
  APP.busy = Boolean(busy);

  const button = document.getElementById('btnActivate');
  if (!button) return;

  button.disabled = APP.busy;
  button.innerHTML = APP.busy
    ? '<span class="spinner-border spinner-border-sm me-2"></span>Memvalidasi lisensi...'
    : '<i class="bi bi-shield-check me-2"></i>Aktivasi Aplikasi';
}

function showActivationMessage(message, error) {
  const target = document.getElementById('activationMessage');
  if (!target) return;

  target.innerHTML = `
    <div class="${error ? 'error-box' : 'success-box'} mb-3">
      ${escapeHtml(message)}
    </div>
  `;
}

function showActivationSuccess(school) {
  if (!school) {
    showToast('Data identitas sekolah tidak ditemukan.', 'error');
    return;
  }

  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <div class="activation-success">
      <div class="success-icon">
        <i class="bi bi-check-lg"></i>
      </div>

      <h2>Aktivasi Berhasil!</h2>
      <p>Lisensi sekolah telah berhasil divalidasi.</p>

      <div class="school-identity">
        <div>Identitas sekolah</div>
        <div><strong>Nama Sekolah:</strong> ${escapeHtml(school.name || school.schoolName || '')}</div>
        <div><strong>NPSN:</strong> ${escapeHtml(school.npsn || '')}</div>
      </div>

      <button type="button" id="btnActivationContinue">
        Lanjutkan <i class="bi bi-arrow-right"></i>
      </button>
    </div>
  `;

  document.getElementById('btnActivationContinue')
    ?.addEventListener('click', function() {
      showWelcome({
        schoolId: school.id || school.schoolId || '',
        npsn: school.npsn || '',
        schoolName: school.name || school.schoolName || ''
      });
    });
}

function showWelcome(school) {
  const app = document.getElementById('app');

  if (!school) {
    showToast('Identitas sekolah tidak ditemukan.', 'error');
    return;
  }

  app.innerHTML = `
    <div class="database-ready">
      <div class="loader-logo">
        <i class="bi bi-building-check"></i>
      </div>

      <h2>Instalasi Berhasil</h2>
      <p>Aplikasi telah teraktivasi untuk sekolah berikut.</p>

      <div class="school-identity">
        <strong>${escapeHtml(school.schoolName || school.name || '')}</strong>
        <div>NPSN: ${escapeHtml(school.npsn || '')}</div>
        <div>ID Sekolah: ${escapeHtml(school.schoolId || school.id || '')}</div>
      </div>

      <div class="installation-info">
        <i class="bi bi-info-circle"></i>
        Fondasi aplikasi M1 aktif. Silakan lanjutkan untuk
        membuat database sekolah pada tahap berikutnya.
      </div>

      <button type="button" id="btnContinueM2">
        Lanjutkan ke M2
        <i class="bi bi-arrow-right"></i>
      </button>

      <div class="app-version">
        SMP QR Attendance · v${escapeHtml(APP_VERSION_DISPLAY)}
      </div>
    </div>
  `;

  document.getElementById('btnContinueM2')
    .addEventListener('click', function() {
      startDatabaseSetup();
    });
}

function showExpired(school) {
  document.getElementById('app').innerHTML = `
    <main class="app-shell">
      <section class="activation-card text-center">
        <div class="brand-icon mx-auto">
          <i class="bi bi-shield-exclamation"></i>
        </div>

        <h4 class="fw-bold text-danger">
          Lisensi Kedaluwarsa
        </h4>

        <p class="text-secondary small">
          Lisensi aplikasi sekolah ini sudah tidak berlaku.
        </p>

        <div class="info-box text-start">
          Sekolah: ${escapeHtml(school?.schoolName || '-')}
          <br>
          Silakan hubungi penerbit aplikasi untuk
          perpanjangan lisensi.
        </div>
      </section>
    </main>
  `;
}

function showFatalError(message) {
  document.getElementById('app').innerHTML = `
    <main class="app-shell">
      <section class="activation-card text-center">
        <div class="brand-icon mx-auto">
          <i class="bi bi-exclamation-triangle"></i>
        </div>
        <h5 class="fw-bold">Terjadi Kesalahan</h5>
        <p class="text-secondary small">
          ${escapeHtml(message)}
        </p>
        <button type="button" class="btn-primary-custom" id="btnRetryFatal">
          Coba Lagi
        </button>
      </section>
    </main>
  `;

  document.getElementById('btnRetryFatal')
    ?.addEventListener('click', initApp);
}

function handleError(error) {
  showFatalError(
    error?.message || 'Tidak dapat terhubung ke server.'
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, function(char) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char];
  });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');

  // Fallback jika elemen toast tidak tersedia
  if (!container) {
    console.log('[TOAST]', type, message);
    alert(message);
    return;
  }

  const toast = document.createElement('div');

  const colors = {
    success: '#16a34a',
    error: '#dc2626',
    warning: '#d97706',
    info: '#2563eb'
  };

  toast.style.cssText = `
    background: ${colors[type] || colors.info};
    color: white;
    padding: 13px 18px;
    border-radius: 10px;
    margin-bottom: 10px;
    box-shadow: 0 5px 20px rgba(0,0,0,.15);
    font-size: 14px;
    animation: fadeInToast .25s ease;
    max-width: 350px;
  `;

  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(function() {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity .3s';

    setTimeout(function() {
      toast.remove();
    }, 300);
  }, 3500);
}


function startDatabaseSetup() {
  const app = document.getElementById('app');

  app.innerHTML = `
    <div class="database-setup">
      <div class="loader-logo">
        <i class="bi bi-database-check"></i>
      </div>

      <h2>Menyiapkan Database</h2>
      <p>Membuat database khusus sekolah Anda.</p>

      <div class="setup-progress">
        <div class="skeleton skeleton-text"></div>
        <div class="skeleton skeleton-card"></div>
      </div>

      <p id="databaseProgress">
        Menghubungkan ke Google Sheets...
      </p>
    </div>
  `;

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showDatabaseError(
          response && response.message
            ? response.message
            : 'Gagal menyiapkan database.'
        );
        return;
      }

      showDatabaseReady(response.database);
    })
    .withFailureHandler(function(error) {
      console.error('Database setup error:', error);
      showDatabaseError(
        error.message || 'Gagal menghubungi server.'
      );
    })
    .initializeDatabase();
}

function showDatabaseReady(database) {
  const app = document.getElementById('app');

  app.innerHTML = `
    <div class="database-ready">
      <div class="success-icon">
        <i class="bi bi-check-lg"></i>
      </div>

      <h2>Database Siap!</h2>
      <p>Database sekolah berhasil dibuat.</p>

      <div class="school-identity">
        <strong>${escapeHtml(database.name)}</strong>
        <div>Versi Database: ${escapeHtml(database.version)}</div>
        <div>Jumlah Sheet: ${database.totalSheets}</div>
      </div>

      <a
        href="${escapeHtml(database.url)}"
        target="_blank"
        rel="noopener noreferrer"
        class="database-link"
      >
        <i class="bi bi-file-earmark-spreadsheet"></i>
        Buka Database Google Sheets
      </a>

      <button type="button" id="btnContinueApp">
        Masuk ke Aplikasi
        <i class="bi bi-arrow-right"></i>
      </button>
    </div>
  `;

  document.getElementById('btnContinueApp')
    .addEventListener('click', function() {
      showDatabaseDashboard();
    });
}

function showDatabaseError(message) {
  document.getElementById('app').innerHTML = `
    <div class="database-error">
      <div class="error-icon">
        <i class="bi bi-exclamation-triangle"></i>
      </div>

      <h2>Database Belum Siap</h2>
      <p>${escapeHtml(message)}</p>

      <button type="button" id="btnRetryDbSetup">
        Coba Lagi
        <i class="bi bi-arrow-clockwise"></i>
      </button>
    </div>
  `;

  document.getElementById('btnRetryDbSetup')
    ?.addEventListener('click', startDatabaseSetup);
}

const AUTH_SESSION_KEY = 'SMPQR_AUTH_SESSION';

function showDatabaseDashboard() {
  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showDatabaseError(
          response && response.message
            ? response.message
            : 'Gagal memeriksa akun pengguna.'
        );
        return;
      }

      if (!response.adminExists) {
        renderInitialAdminSetup();
        return;
      }

      const token = sessionStorage.getItem(
        AUTH_SESSION_KEY
      );

      if (token) {
        google.script.run
          .withSuccessHandler(function(result) {
            if (result && result.authenticated) {
              showRoleHome(result.user);
            } else {
              sessionStorage.removeItem(AUTH_SESSION_KEY);
              renderLogin();
            }
          })
          .withFailureHandler(function() {
            sessionStorage.removeItem(AUTH_SESSION_KEY);
            renderLogin();
          })
          .getCurrentUser(token);

      } else {
        renderLogin();
      }
    })
    .withFailureHandler(function(error) {
      showDatabaseError(
        error.message || 'Gagal memeriksa database.'
      );
    })
    .getAuthSetupState();
}

/* =========================================
   INITIAL ADMIN FORM
========================================= */

function renderInitialAdminSetup() {
  document.getElementById('app').innerHTML = `
    <div class="auth-card">
      <div class="loader-logo">
        <i class="bi bi-shield-lock"></i>
      </div>

      <h2>Buat Administrator</h2>
      <p>Buat akun Admin pertama untuk mengelola aplikasi sekolah.</p>

      <form id="initialAdminForm">
        <label>Nama Administrator</label>
        <input
          type="text"
          id="adminName"
          class="auth-input"
          placeholder="Nama lengkap"
          required
          minlength="3"
          maxlength="100"
        >

        <label>Username</label>
        <input
          type="text"
          id="adminUsername"
          class="auth-input"
          placeholder="Contoh: administrator"
          required
          minlength="4"
          maxlength="30"
          autocomplete="username"
        >

        <label>Password</label>
        <input
          type="password"
          id="adminPassword"
          class="auth-input"
          placeholder="Minimal 10 karakter"
          required
          autocomplete="new-password"
        >

        <label>Konfirmasi Password</label>
        <input
          type="password"
          id="adminPasswordConfirm"
          class="auth-input"
          placeholder="Ulangi password"
          required
          autocomplete="new-password"
        >

        <p class="auth-hint">
          Password harus memiliki huruf besar, huruf kecil,
          dan angka.
        </p>

        <button type="submit" id="btnCreateAdmin">
          Buat Akun Administrator
          <i class="bi bi-arrow-right"></i>
        </button>
      </form>
    </div>
  `;

  document.getElementById('initialAdminForm')
    .addEventListener('submit', submitInitialAdmin);
}

function submitInitialAdmin(event) {
  event.preventDefault();

  const name = document.getElementById('adminName').value.trim();
  const username = document.getElementById('adminUsername').value.trim();
  const password = document.getElementById('adminPassword').value;
  const confirm = document.getElementById('adminPasswordConfirm').value;
  const button = document.getElementById('btnCreateAdmin');

  if (password !== confirm) {
    showToast('Konfirmasi password tidak sama.', 'error');
    return;
  }

  button.disabled = true;
  button.textContent = 'Membuat akun...';

  google.script.run
    .withSuccessHandler(function(response) {
      button.disabled = false;
      button.textContent = 'Buat Akun Administrator';

      if (!response || !response.success) {
        showToast(
          response && response.message
            ? response.message
            : 'Gagal membuat akun administrator.',
          'error'
        );
        return;
      }

      sessionStorage.setItem(
        AUTH_SESSION_KEY,
        response.session.token
      );

      showToast('Akun Administrator berhasil dibuat.', 'success');
      showRoleHome(response.session.user);
    })
    .withFailureHandler(function(error) {
      button.disabled = false;
      button.textContent = 'Buat Akun Administrator';
      showToast(error.message || 'Terjadi kesalahan.', 'error');
    })
    .createInitialAdmin({
      name: name,
      username: username,
      password: password
    });
}

/* =========================================
   LOGIN FORM
========================================= */

function renderLogin() {
  document.getElementById('app').innerHTML = `
    <div class="auth-card">
      <div class="loader-logo">
        <i class="bi bi-qr-code-scan"></i>
      </div>

      <h2>Login Aplikasi</h2>
      <p>Masuk menggunakan akun yang telah terdaftar.</p>

      <form id="loginForm">
        <label>Username</label>
        <input
          type="text"
          id="loginUsername"
          class="auth-input"
          placeholder="Masukkan username"
          required
          autocomplete="username"
        >

        <label>Password</label>
        <input
          type="password"
          id="loginPassword"
          class="auth-input"
          placeholder="Masukkan password"
          required
          autocomplete="current-password"
        >

        <button type="submit" id="btnLogin">
          Masuk
          <i class="bi bi-arrow-right"></i>
        </button>
      </form>

      <div class="app-version">
        SMP QR Attendance
      </div>
    </div>
  `;

  document.getElementById('loginForm')
    .addEventListener('submit', submitLogin);
}

function submitLogin(event) {
  event.preventDefault();

  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const button = document.getElementById('btnLogin');

  button.disabled = true;
  button.textContent = 'Memeriksa akun...';

  google.script.run
    .withSuccessHandler(function(response) {
      button.disabled = false;
      button.textContent = 'Masuk';

      if (!response || !response.success) {
        showToast(
          response && response.message
            ? response.message
            : 'Login gagal.',
          'error'
        );
        return;
      }

      sessionStorage.setItem(
        AUTH_SESSION_KEY,
        response.session.token
      );

      showRoleHome(response.session.user);
    })
    .withFailureHandler(function(error) {
      button.disabled = false;
      button.textContent = 'Masuk';
      showToast(error.message || 'Terjadi kesalahan.', 'error');
    })
    .loginUser({
      username: username,
      password: password
    });
}

/* =========================================
   M4 - SPA LAYOUT & ROLE DASHBOARD
========================================= */

const M4_MENU = {
  admin: [
    { section: 'DASHBOARD' },
    { id: 'dashboard', label: 'Dashboard', icon: 'bi-grid-1x2-fill' },
    { section: 'DATA MASTER' },
    { id: 'tahun', label: 'Tahun Pelajaran', icon: 'bi-calendar-range' },
    { id: 'semester', label: 'Semester', icon: 'bi-calendar2-week' },
    { id: 'kelas', label: 'Data Kelas', icon: 'bi-door-open' },
    { id: 'siswa', label: 'Data Siswa', icon: 'bi-people' },
    { id: 'libur', label: 'Kalender Libur', icon: 'bi-calendar-x' },
    { section: 'MANAJEMEN ABSENSI' },
    { id: 'qr', label: 'Manajemen QR Code', icon: 'bi-qr-code' },
    { id: 'pengaturan', label: 'Pengaturan Absensi', icon: 'bi-clock-history' },
    { id: 'scanner', label: 'Pemindaian QR', icon: 'bi-qr-code-scan' },
    { id: 'manual', label: 'Absensi Manual', icon: 'bi-pencil-square' },
    { id: 'laporan', label: 'Laporan Absensi', icon: 'bi-file-earmark-bar-graph' },
    { id: 'monitoring', label: 'Monitoring Siswa', icon: 'bi-person-lines-fill' },
    { id: 'terakhir', label: 'Absensi Terakhir', icon: 'bi-clock-history' },
    { section: 'PENGATURAN SISTEM' },
    { id: 'pengguna', label: 'Manajemen Pengguna', icon: 'bi-person-gear' },
    { id: 'sekolah', label: 'Identitas Sekolah', icon: 'bi-building' }
  ],

  bk: [
    { section: 'MENU UTAMA' },
    { id: 'dashboard', label: 'Dashboard', icon: 'bi-grid-1x2-fill' },
    { id: 'siswa', label: 'Data Siswa', icon: 'bi-people' },
    { id: 'kelas', label: 'Data Kelas', icon: 'bi-door-open' },
    { id: 'qr', label: 'Manajemen QR Code', icon: 'bi-qr-code' },
    { section: 'PEMANTAUAN' },
    { id: 'laporan', label: 'Rekap Absensi', icon: 'bi-file-earmark-bar-graph' },
    { id: 'monitoring', label: 'Monitoring Siswa', icon: 'bi-person-lines-fill' }
  ],

  operator: [
    { section: 'OPERASIONAL' },
    { id: 'dashboard', label: 'Dashboard', icon: 'bi-grid-1x2-fill' },
    { id: 'scanner', label: 'Pemindaian QR', icon: 'bi-qr-code-scan' },
    { id: 'manual', label: 'Absensi Manual', icon: 'bi-pencil-square' },
    { id: 'terakhir', label: 'Absensi Terakhir', icon: 'bi-clock-history' }
  ]
};

const M4_ROLE_NAMES = {
  admin: 'Administrator',
  bk: 'Bimbingan Konseling',
  operator: 'Operator Absensi'
};

let M4_CURRENT_USER = null;
let M4_CURRENT_PAGE = 'dashboard';
let M4_DASHBOARD_DATA = null;

function showRoleHome(user) {
  if (!user || !user.role || !M4_MENU[user.role]) {
    showToast('Role pengguna tidak dikenali.', 'error');
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    renderLogin();
    return;
  }

  M4_CURRENT_USER = user;
  M4_CURRENT_PAGE = 'dashboard';

  renderAppLayout();
  loadDashboard();
}

function renderAppLayout() {
  const user = M4_CURRENT_USER;
  const role = user.role;
  const menus = M4_MENU[role] || [];

  const menuHtml = menus.map(function(item) {
    if (item.section) {
      return `<div class="sidebar-section">${escapeHtml(item.section)}</div>`;
    }

    const active = item.id === M4_CURRENT_PAGE ? 'active' : '';
    const stage = item.stage && item.stage !== 'M4'
      ? `<span class="menu-stage">${escapeHtml(item.stage)}</span>`
      : '';

    return `
      <button
        type="button"
        class="sidebar-link ${active}"
        data-page="${escapeHtml(item.id)}"
        title="${escapeHtml(item.label)}"
      >
        <i class="bi ${escapeHtml(item.icon)}"></i>
        <span>${escapeHtml(item.label)}</span>
        ${stage}
      </button>
    `;
  }).join('');

  document.getElementById('app').innerHTML = `
    <div class="app-layout" id="appLayout">

      <div class="sidebar-overlay" id="sidebarOverlay"></div>

      <aside class="app-sidebar" id="appSidebar">
        <div class="sidebar-brand">
          <div class="sidebar-brand-icon">
            <i class="bi bi-qr-code-scan"></i>
          </div>
          <div class="sidebar-brand-text">
            <strong>SMP QR</strong>
            <small>Attendance System</small>
          </div>
          <button type="button" class="sidebar-close" id="btnSidebarClose">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="sidebar-school">
          <div class="school-avatar">
            <i class="bi bi-building"></i>
          </div>
          <div>
            <strong>Sistem Absensi</strong>
            <small>Database Sekolah</small>
          </div>
        </div>

        <nav class="sidebar-nav">
          ${menuHtml}
        </nav>

        <div class="sidebar-footer">
          <div class="sidebar-user">
            <div class="user-avatar">${escapeHtml((user.name || 'U').substring(0, 1).toUpperCase())}</div>
            <div class="user-info">
              <strong>${escapeHtml(user.name)}</strong>
              <small>${escapeHtml(M4_ROLE_NAMES[role])}</small>
            </div>
          </div>
          <button type="button" class="sidebar-logout" id="btnLogout">
            <i class="bi bi-box-arrow-right"></i>
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <main class="app-main">
        <header class="app-topbar">
          <div class="topbar-left">
            <button type="button" class="btn-menu-toggle" id="btnSidebarToggle">
              <i class="bi bi-list"></i>
            </button>
            <div>
              <div class="topbar-title" id="topbarTitle">Dashboard</div>
              <div class="topbar-subtitle" id="topbarDate">Memuat tanggal...</div>
            </div>
          </div>

          <div class="topbar-user">
            <div class="topbar-user-text">
              <strong>${escapeHtml(user.name)}</strong>
              <small>${escapeHtml(M4_ROLE_NAMES[role])}</small>
            </div>
            <div class="topbar-avatar">
              ${escapeHtml((user.name || 'U').substring(0, 1).toUpperCase())}
            </div>
          </div>
        </header>

        <section class="app-content" id="pageContent">
          ${renderDashboardSkeleton()}
        </section>

        <footer class="app-footer-main">
          SMP QR Attendance · v${escapeHtml(APP_VERSION_DISPLAY)}
        </footer>
      </main>
    </div>
  `;

  document.querySelectorAll('.sidebar-link').forEach(function(button) {
    button.addEventListener('click', function() {
      navigatePage(this.dataset.page);
    });
  });

  document.getElementById('btnSidebarToggle')
    .addEventListener('click', openSidebar);

  document.getElementById('btnSidebarClose')
    .addEventListener('click', closeSidebar);

  document.getElementById('sidebarOverlay')
    .addEventListener('click', closeSidebar);

  document.getElementById('btnLogout')
    .addEventListener('click', logoutCurrentUser);
}

function navigatePage(page) {
  const menus = M4_MENU[M4_CURRENT_USER.role] || [];
  const menu = menus.find(item => item.id === page);

  if (typeof m9StopBeforeNavigate === 'function') {
    m9StopBeforeNavigate();
  }
  if (typeof m13StopPolling === 'function') {
    m13StopPolling();
  }

  if (!menu) return;

  M4_CURRENT_PAGE = page;

  document.querySelectorAll('.sidebar-link').forEach(function(button) {
    button.classList.toggle(
      'active',
      button.dataset.page === page
    );
  });

  closeSidebar();

  if (page === 'dashboard') {
    setPageTitle('Dashboard');
    loadDashboard();
    return;
  }

  if (page === 'pengguna' && M4_CURRENT_USER.role === 'admin') {
    renderUsersPage('pengguna');
    return;
  }

  if (page === 'tahun') {
    renderMasterDataPage('tahun');
    return;
  }
  if (page === 'semester') {
    renderMasterDataPage('semester');
    return;
  }
  if (page === 'kelas') {
    renderMasterDataPage('kelas');
    return;
  }
  if (page === 'siswa') {
    renderMasterDataPage('siswa');
    return;
  }

  if (page === 'qr') {
    renderQrManagementPage();
    return;
  }

  if (page === 'pengaturan') {
    renderAttendanceSettingsPage();
    return;
  }

  if (page === 'scanner') {
    renderScannerPage();
    return;
  }

  if (page === 'sekolah') {
    renderSchoolIdentityPage();
    return;
  }

  if (page === 'manual') {
    renderManualAttendancePage();
    return;
  }

  if (page === 'monitoring') {
    renderMonitoringPage();
    return;
  }

  if (page === 'laporan') {
    renderAttendanceReportPage();
    return;
  }

  if (page === 'terakhir' || page === 'absensi-terakhir') {
    renderRecentAttendancePage();
    return;
  }

  if (page === 'libur') {
    renderHolidayCalendarPage();
    return;
  }

  const title = menu.label;
  setPageTitle(title);

  renderModulePlaceholder(title, menu.stage || 'M4');
}

function setPageTitle(title) {
  const element = document.getElementById('topbarTitle');
  if (element) element.textContent = title;
}

function openSidebar() {
  document.getElementById('appLayout')?.classList.add('sidebar-open');
}

function closeSidebar() {
  document.getElementById('appLayout')?.classList.remove('sidebar-open');
}

function renderDashboardSkeleton() {
  return `
    <div class="dashboard-heading">
      <div>
        <div class="skeleton skeleton-title" style="width:220px;margin:0 0 12px"></div>
        <div class="skeleton skeleton-text" style="width:280px;margin:0"></div>
      </div>
    </div>

    <div class="dashboard-card-grid">
      ${Array.from({length: 4}).map(() => `
        <div class="stat-card stat-skeleton">
          <div class="skeleton skeleton-circle"></div>
          <div class="stat-skeleton-text">
            <div class="skeleton skeleton-text"></div>
            <div class="skeleton skeleton-title"></div>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="dashboard-panel">
      <div class="skeleton skeleton-title" style="width:190px;margin:0 0 20px"></div>
      <div class="skeleton skeleton-card" style="height:180px;margin:0"></div>
    </div>
  `;
}

function loadDashboard() {
  const content = document.getElementById('pageContent');
  if (!content) return;

  content.innerHTML = renderDashboardSkeleton();

  const token = sessionStorage.getItem(AUTH_SESSION_KEY);

  if (!token) {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    renderLogin();
    return;
  }

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(
          response && response.message
            ? response.message
            : 'Gagal memuat dashboard.',
          'error'
        );

        if (String(response?.message || '').toLowerCase().includes('sesi')) {
          sessionStorage.removeItem(AUTH_SESSION_KEY);
          renderLogin();
          return;
        }

        content.innerHTML = `
          <div class="dashboard-error">
            <i class="bi bi-exclamation-triangle"></i>
            <h3>Dashboard tidak dapat dimuat</h3>
            <p>${escapeHtml(response?.message || 'Terjadi kesalahan.')}</p>
            <button type="button" class="btn-retry" id="btnRetryDashboard">
              <i class="bi bi-arrow-clockwise"></i> Coba Lagi
            </button>
          </div>
        `;

        document.getElementById('btnRetryDashboard')
          .addEventListener('click', loadDashboard);
        return;
      }

      M4_DASHBOARD_DATA = response;
      renderDashboard(response);
    })
    .withFailureHandler(function(error) {
      content.innerHTML = `
        <div class="dashboard-error">
          <i class="bi bi-wifi-off"></i>
          <h3>Koneksi bermasalah</h3>
          <p>${escapeHtml(error.message || 'Tidak dapat menghubungi server.')}</p>
          <button type="button" class="btn-retry" id="btnRetryDashboard">
            <i class="bi bi-arrow-clockwise"></i> Coba Lagi
          </button>
        </div>
      `;

      document.getElementById('btnRetryDashboard')
        .addEventListener('click', loadDashboard);
    })
    .getDashboardData(token);
}

function renderDashboard(response) {
  const user = response.user;
  const data = response.summary;
  const role = user.role;

  const dateElement = document.getElementById('topbarDate');
  if (dateElement) dateElement.textContent = response.date || '';

  const cards = getDashboardCards(role, data);

  const cardHtml = cards.map(function(card) {
    return `
      <article class="stat-card">
        <div class="stat-icon ${escapeHtml(card.color)}">
          <i class="bi ${escapeHtml(card.icon)}"></i>
        </div>
        <div class="stat-info">
          <span>${escapeHtml(card.label)}</span>
          <strong>${Number(card.value || 0).toLocaleString('id-ID')}</strong>
          <small>${escapeHtml(card.note || '')}</small>
        </div>
      </article>
    `;
  }).join('');

  const roleIntro = {
    admin: 'Pantau kondisi data dan aktivitas sistem absensi sekolah.',
    bk: 'Pantau ringkasan kehadiran siswa untuk mendukung tindak lanjut BK.',
    operator: 'Ringkasan operasional pencatatan kehadiran hari ini.'
  };

  const content = document.getElementById('pageContent');

  content.innerHTML = `
    <div class="dashboard-heading">
      <div>
        <div class="dashboard-eyebrow">RINGKASAN SISTEM</div>
        <h1>Selamat datang, ${escapeHtml(user.name)}</h1>
        <p>${escapeHtml(roleIntro[role] || '')}</p>
      </div>
      <div class="dashboard-date">
        <i class="bi bi-calendar3"></i>
        ${escapeHtml(response.date || '')}
      </div>
    </div>

    <div class="dashboard-card-grid">
      ${cardHtml}
    </div>

    ${renderAttendancePanel(data, role)}

    <div class="dashboard-bottom-grid">
      <div class="dashboard-panel">
        <div id="dashboardInsights"></div>
      </div>
 
      <div class="dashboard-panel quick-panel">
        <div class="panel-heading">
          <div>
            <h3>Akses Cepat</h3>
            <p>Menu sesuai hak akses Anda</p>
          </div>
          <i class="bi bi-lightning-charge"></i>
        </div>

        ${renderQuickActions(role)}
      </div>
    </div>
  `;
  loadDashboardInsights();
}

function getDashboardCards(role, data) {
  if (role === 'admin') {
    return [
      {label:'Total Siswa',value:data.totalSiswa,icon:'bi-people',color:'blue',note:'Seluruh data siswa'},
      {label:'Siswa Aktif',value:data.siswaAktif,icon:'bi-person-check',color:'green',note:'Status aktif'},
      {label:'Total Kelas',value:data.totalKelas,icon:'bi-door-open',color:'purple',note:'Seluruh rombongan belajar'},
      {label:'Pengguna Aktif',value:data.penggunaAktif,icon:'bi-person-gear',color:'orange',note:'Akun sistem aktif'}
    ];
  }

  if (role === 'bk') {
    return [
      {label:'Total Siswa',value:data.totalSiswa,icon:'bi-people',color:'blue',note:'Data seluruh siswa'},
      {label:'Siswa Aktif',value:data.siswaAktif,icon:'bi-person-check',color:'green',note:'Status aktif'},
      {label:'Total Kelas',value:data.totalKelas,icon:'bi-door-open',color:'purple',note:'Rombongan belajar'},
      {label:'Catatan Tidak Hadir',value:data.izinHariIni + data.alpaHariIni,icon:'bi-clipboard2-pulse',color:'orange',note:'Izin, sakit, dan alpa hari ini'}
    ];
  }

  return [
    {label:'Total Siswa',value:data.totalSiswa,icon:'bi-people',color:'blue',note:'Data siswa terdaftar'},
    {label:'Absensi Hari Ini',value:data.totalAbsensiHariIni,icon:'bi-qr-code-scan',color:'purple',note:'Catatan yang masuk hari ini'},
    {label:'Hadir',value:data.hadirHariIni,icon:'bi-check-circle',color:'green',note:'Status hadir'},
    {label:'Belum Hadir / Lainnya',value:Math.max(0,data.totalSiswa - data.hadirHariIni - data.terlambatHariIni),icon:'bi-clock-history',color:'orange',note:'Perlu pemeriksaan lebih lanjut'}
  ];
}

function renderAttendancePanel(data, role) {
  const total = Number(data.totalAbsensiHariIni || 0);
  const hadir = Number(data.hadirHariIni || 0);
  const terlambat = Number(data.terlambatHariIni || 0);
  const izin = Number(data.izinHariIni || 0);
  const alpa = Number(data.alpaHariIni || 0);

  return `
    <div class="dashboard-panel attendance-panel">
      <div class="panel-heading">
        <div>
          <h3>Aktivitas Absensi</h3>
          <p>Total catatan absensi yang masuk hari ini</p>
        </div>
        <div class="panel-total">
          <strong>${total.toLocaleString('id-ID')}</strong>
          <small>Catatan</small>
        </div>
      </div>

      <div class="attendance-progress">
        <div class="progress-segment progress-hadir" style="width:${total ? hadir / total * 100 : 0}%"></div>
        <div class="progress-segment progress-terlambat" style="width:${total ? terlambat / total * 100 : 0}%"></div>
        <div class="progress-segment progress-izin" style="width:${total ? izin / total * 100 : 0}%"></div>
        <div class="progress-segment progress-alpa" style="width:${total ? alpa / total * 100 : 0}%"></div>
      </div>

      <div class="attendance-legend">
        <span><i class="legend-dot bg-hadir"></i>Hadir</span>
        <span><i class="legend-dot bg-terlambat"></i>Terlambat</span>
        <span><i class="legend-dot bg-izin"></i>Izin/Sakit/Haid</span>
        <span><i class="legend-dot bg-alpa"></i>Alpa</span>
      </div>
    </div>
  `;
}

function renderSummaryRow(label, value, color) {
  return `
    <div class="summary-row">
      <span><i class="summary-dot ${color}"></i>${escapeHtml(label)}</span>
      <strong>${Number(value || 0).toLocaleString('id-ID')}</strong>
    </div>
  `;
}

function renderQuickActions(role) {
  const actions = {
    admin: [
      {label:'Data Siswa',icon:'bi-people',page:'siswa'},
      {label:'Data Kelas',icon:'bi-door-open',page:'kelas'},
      {label:'Manajemen Pengguna',icon:'bi-person-gear',page:'pengguna'},
      {label:'Pemindaian QR',icon:'bi-qr-code-scan',page:'scanner'}
    ],
    bk: [
      {label:'Data Siswa',icon:'bi-people',page:'siswa'},
      {label:'Data Kelas',icon:'bi-door-open',page:'kelas'},
      {label:'Rekap Absensi',icon:'bi-file-earmark-bar-graph',page:'laporan'}
    ],
    operator: [
      {label:'Pemindaian QR',icon:'bi-qr-code-scan',page:'scanner'},
      {label:'Absensi Manual',icon:'bi-pencil-square',page:'manual'},
      {label:'Absensi Terakhir',icon:'bi-clock-history',page:'terakhir'}
    ]
  };

  return (actions[role] || []).map(function(item) {
    return `
      <button type="button" class="quick-action" data-quick-page="${escapeHtml(item.page)}">
        <span><i class="bi ${escapeHtml(item.icon)}"></i></span>
        <strong>${escapeHtml(item.label)}</strong>
        <i class="bi bi-chevron-right quick-arrow"></i>
      </button>
    `;
  }).join('');
}

function renderModulePlaceholder(title, stage) {
  const content = document.getElementById('pageContent');

  content.innerHTML = `
    <div class="module-placeholder">
      <div class="placeholder-icon">
        <i class="bi bi-cone-striped"></i>
      </div>
      <span class="placeholder-stage">TAHAP ${escapeHtml(stage)}</span>
      <h2>${escapeHtml(title)}</h2>
      <p>Modul ini akan dikembangkan pada ${escapeHtml(stage)} sesuai roadmap SMP QR Attendance.</p>
      <button type="button" class="btn-retry" id="btnBackDashboard">
        <i class="bi bi-arrow-left"></i> Kembali ke Dashboard
      </button>
    </div>
  `;

  document.getElementById('btnBackDashboard')
    .addEventListener('click', function() {
      navigatePage('dashboard');
    });
}

function renderUserManagementPlaceholder() {
  renderModulePlaceholder('Manajemen Pengguna', 'M4');
  showToast('Fitur pengelolaan pengguna lanjutan akan diselesaikan pada modul berikutnya.', 'info');
}

/* Event delegation untuk akses cepat */
document.addEventListener('click', function(event) {
  const button = event.target.closest('[data-quick-page]');
  if (button) navigatePage(button.dataset.quickPage);
});

function logoutCurrentUser() {
  const token = sessionStorage.getItem(AUTH_SESSION_KEY);

  sessionStorage.removeItem(AUTH_SESSION_KEY);

  M4_CURRENT_USER = null;
  M4_DASHBOARD_DATA = null;

  renderLogin();

  if (token) {
    google.script.run
      .withFailureHandler(function(error) {
        console.warn('Logout server:', error);
      })
      .logoutUser(token);
  }
}


/* =========================================
   M5 - DASHBOARD INSIGHTS
========================================= */

function loadDashboardInsights() {
  const token = sessionStorage.getItem(AUTH_SESSION_KEY);
  const target = document.getElementById('dashboardInsights');
  if (!target) return;

  target.innerHTML = `
    <div class="m5-loading">
      <div class="skeleton skeleton-title"></div>
      <div class="m5-loading-grid">
        <div class="skeleton skeleton-card"></div>
        <div class="skeleton skeleton-card"></div>
      </div>
      <div class="skeleton m5-loading-chart"></div>
    </div>
  `;

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        target.innerHTML = `
          <div class="m5-error">
            ${escapeHtml(response?.message || 'Statistik gagal dimuat.')}
            <button type="button" data-m5-retry="1">Coba lagi</button>
          </div>
        `;
        return;
      }
      renderDashboardInsights(response);
    })
    .withFailureHandler(function(error) {
      target.innerHTML = `
        <div class="m5-error">
          ${escapeHtml(error?.message || 'Koneksi gagal.')}
          <button type="button" onclick="loadDashboardInsights()">Coba lagi</button>
        </div>
      `;
    })
    .getDashboardAnalytics(token, 7);
}

function renderDashboardInsights(data) {
  const target = document.getElementById('dashboardInsights');
  if (!target) return;

  const s = data.summary || {};
  const a = s.absensiHariIni || {};
  const trend = data.trend || [];
  const maxTotal = Math.max(1, ...trend.map(x => Number(x.total || 0)));

  const statusCards = [
    {label:'Hadir',value:a.hadir || 0,cls:'m5-green',icon:'bi-check-circle'},
    {label:'Terlambat',value:a.terlambat || 0,cls:'m5-orange',icon:'bi-clock'},
    {label:'Izin / Sakit',value:(a.izin || 0)+(a.sakit || 0),cls:'m5-blue',icon:'bi-envelope'},
    {label:'Alpa',value:a.alpa || 0,cls:'m5-red',icon:'bi-x-circle'}
  ];

  const trendHtml = trend.map(function(item) {
    const total = Number(item.total || 0);
    const height = Math.max(5, Math.round(total / maxTotal * 100));
    return `
      <div class="m5-chart-column">
        <div class="m5-chart-value">${total}</div>
        <div class="m5-chart-track">
          <div class="m5-chart-bar" style="height:${height}%"></div>
        </div>
        <div class="m5-chart-label">${escapeHtml(item.label)}</div>
      </div>
    `;
  }).join('');

  const classHtml = (data.topClasses || []).length
    ? data.topClasses.map(function(item, index) {
        return `
          <div class="m5-class-row">
            <div class="m5-class-rank">${index + 1}</div>
            <div class="m5-class-info">
              <strong>${escapeHtml(item.name)}</strong>
              <small>${Number(item.hadir || 0)} hadir/terlambat</small>
            </div>
            <span class="m5-class-total">${Number(item.total || 0)}</span>
          </div>
        `;
      }).join('')
    : '<div class="m5-empty">Belum ada data absensi.</div>';

  const activityHtml = (data.recentActivities || []).length
    ? data.recentActivities.map(function(item) {
        return `
          <div class="m5-activity-row">
            <div class="m5-activity-icon"><i class="bi bi-activity"></i></div>
            <div class="m5-activity-info">
              <strong>${escapeHtml(item.activity)}</strong>
              <small>${escapeHtml(item.username)} · ${escapeHtml(item.module)}</small>
              ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
            </div>
            <time>${escapeHtml(item.time || item.date || '')}</time>
          </div>
        `;
      }).join('')
    : '<div class="m5-empty">Belum ada aktivitas tercatat.</div>';

  target.innerHTML = `
    <section class="m5-section">
      <div class="m5-section-heading">
        <div>
          <h3>Analitik Kehadiran</h3>
          <p>Ringkasan kehadiran hari ini dan tren 7 hari terakhir.</p>
        </div>
        <span class="m5-date">${escapeHtml(data.today || '')}</span>
      </div>

      <div class="m5-status-grid">
        ${statusCards.map(item => `
          <div class="m5-status-card ${item.cls}">
            <div class="m5-status-icon"><i class="bi ${item.icon}"></i></div>
            <div>
              <small>${item.label}</small>
              <strong>${Number(item.value)}</strong>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="m5-panel">
        <div class="m5-panel-heading">
          <div>
            <h4>Tren Absensi</h4>
            <p>Total catatan absensi per hari</p>
          </div>
          <span>7 Hari</span>
        </div>
        <div class="m5-chart">${trendHtml}</div>
      </div>

      <div class="m5-two-columns">
        <div class="m5-panel">
          <div class="m5-panel-heading">
            <div>
              <h4>Kelas dengan Aktivitas Terbanyak</h4>
              <p>Berdasarkan jumlah catatan absensi</p>
            </div>
          </div>
          ${classHtml}
        </div>

        ${data.role === 'admin' ? `
          <div class="m5-panel">
            <div class="m5-panel-heading">
              <div>
                <h4>Aktivitas Terbaru</h4>
                <p>Log aktivitas pengguna</p>
              </div>
            </div>
            ${activityHtml}
          </div>
        ` : ''}
      </div>

      <div class="m5-academic">
        <div><i class="bi bi-calendar3"></i><span>Tahun Pelajaran</span><strong>${escapeHtml(data.academic?.tahunPelajaran || '-')}</strong></div>
        <div><i class="bi bi-journal-bookmark"></i><span>Semester Aktif</span><strong>${escapeHtml(data.academic?.semester || '-')}</strong></div>
        <div><i class="bi bi-people"></i><span>Siswa Aktif</span><strong>${Number(s.siswaAktif || 0)}</strong></div>
        <div><i class="bi bi-door-open"></i><span>Kelas Aktif</span><strong>${Number(s.kelasAktif || 0)}</strong></div>
      </div>
    </section>
  `;
}


/* =========================================
   M6 - MASTER DATA FRONTEND
========================================= */

let M6_STATE = {
  entity: '',
  page: 1,
  pageSize: 10,
  search: '',
  items: [],
  references: null,
  canWrite: false,
  editing: null
};

const M6_LABELS = {
  tahun: 'Tahun Pelajaran',
  semester: 'Semester',
  kelas: 'Kelas',
  siswa: 'Siswa'
};

function renderMasterDataPage(entity) {
  if (!['tahun', 'semester', 'kelas', 'siswa'].includes(entity)) {
    showToast('Modul master data tidak ditemukan.', 'error');
    return;
  }

  M6_STATE.entity = entity;
  M6_STATE.page = 1;
  M6_STATE.search = '';
  M6_STATE.editing = null;

  if (typeof closeM6ImportPreview === 'function') {
    closeM6ImportPreview();
  }

  const content = document.getElementById('pageContent');
  if (!content) {
    showToast('Area konten aplikasi tidak ditemukan.', 'error');
    return;
  }

  const label = M6_LABELS[entity] || entity;
  const labelLower = label.toLowerCase();
  const isStudent = entity === 'siswa';

  const importButtonsHtml = isStudent ? `
    <button class="m6-secondary-btn" id="m6TemplateButton" type="button">
      <i class="bi bi-filetype-csv"></i> Template CSV
    </button>
    <button class="m6-secondary-btn" id="m6ImportButton" type="button">
      <i class="bi bi-upload"></i> Import CSV/Excel
    </button>
    <input type="file" id="m6ImportFileInput" accept=".csv,.xlsx,.xls" hidden>
  ` : '';

  content.innerHTML = `
    <div class="m6-page">
      <div class="m6-page-heading">
        <div>
          <h2>${escapeHtml(label)}</h2>
          <p>Kelola data ${escapeHtml(labelLower)} sekolah.</p>
        </div>
        <button class="m6-primary-btn" id="m6AddButton" type="button">
          <i class="bi bi-plus-lg"></i> Tambah Data
        </button>
      </div>

      <div class="m6-toolbar">
        <div class="m6-search">
          <i class="bi bi-search"></i>
          <input id="m6SearchInput" type="search"
            placeholder="Cari ${escapeHtml(labelLower)}...">
        </div>
        ${importButtonsHtml}
        <button class="m6-secondary-btn" id="m6ExportButton" type="button">
          <i class="bi bi-download"></i> Export CSV
        </button>
        <button class="m6-secondary-btn" id="m6RefreshButton" type="button">
          <i class="bi bi-arrow-clockwise"></i> Muat Ulang
        </button>
      </div>

      <div id="m6FormContainer"></div>
      <div id="m6ImportPreviewContainer"></div>
      <div id="m6TableContainer"></div>
    </div>
  `;

  document.getElementById('m6AddButton')?.addEventListener('click', function() {
    openM6Form(null);
  });

  document.getElementById('m6RefreshButton')?.addEventListener('click', function() {
    loadM6Data();
  });

  document.getElementById('m6ExportButton')?.addEventListener('click', function() {
    if (typeof exportM6Csv === 'function') exportM6Csv();
  });

  if (isStudent) {
    document.getElementById('m6TemplateButton')?.addEventListener('click', function() {
      if (typeof downloadM6StudentTemplateCsv === 'function') downloadM6StudentTemplateCsv();
    });

    document.getElementById('m6ImportButton')?.addEventListener('click', function() {
      if (!M6_STATE.canWrite) {
        showToast('Anda tidak memiliki hak akses untuk mengimpor data.', 'warning');
        return;
      }
      document.getElementById('m6ImportFileInput')?.click();
    });

    document.getElementById('m6ImportFileInput')?.addEventListener('change', function(event) {
      if (typeof handleM6ImportFileChange === 'function') handleM6ImportFileChange(event);
    });
  }

  let searchTimer = null;
  document.getElementById('m6SearchInput')?.addEventListener('input', function(event) {
    clearTimeout(searchTimer);
    const value = event.target.value;
    searchTimer = setTimeout(function() {
      M6_STATE.search = value;
      M6_STATE.page = 1;
      loadM6Data();
    }, 350);
  });

  loadM6Data();
}

function loadM6Data() {
  const target = document.getElementById('m6TableContainer');
  if (!target) return;

  target.innerHTML = `
    <div class="m6-skeleton-table">
      <div class="skeleton skeleton-title"></div>
      ${Array.from({length:6}).map(() => `
        <div class="skeleton skeleton-card"></div>
      `).join('')}
    </div>
  `;

  const token = sessionStorage.getItem(AUTH_SESSION_KEY);

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        target.innerHTML = `
          <div class="m6-empty">
            <i class="bi bi-exclamation-circle"></i>
            <p>${escapeHtml(response?.message || 'Gagal mengambil data.')}</p>
            <button class="m6-secondary-btn" onclick="loadM6Data()">Coba Lagi</button>
          </div>
        `;
        return;
      }

      M6_STATE.items = response.items || [];
      M6_STATE.references = response.references || null;
      M6_STATE.canWrite = !!response.permission?.canWrite;

      const addButton = document.getElementById('m6AddButton');
      if (addButton) addButton.style.display = M6_STATE.canWrite ? '' : 'none';

      renderM6Table(response);
    })
    .withFailureHandler(function(error) {
      target.innerHTML = `
        <div class="m6-empty">
          <i class="bi bi-wifi-off"></i>
          <p>${escapeHtml(error?.message || 'Koneksi ke server gagal.')}</p>
          <button class="m6-secondary-btn" onclick="loadM6Data()">Coba Lagi</button>
        </div>
      `;
    })
    .getMasterData(token, M6_STATE.entity, {
      page: M6_STATE.page,
      pageSize: M6_STATE.pageSize,
      search: M6_STATE.search
    });
}

function renderM6Table(response) {
  const target = document.getElementById('m6TableContainer');
  if (!target) return;

  const entity = M6_STATE.entity;
  const items = response.items || [];
  const pagination = response.pagination || {};

  let columns = [];

  if (entity === 'tahun') {
    columns = [
      ['nama_tahun_pelajaran', 'Tahun Pelajaran'],
      ['tanggal_mulai', 'Mulai'],
      ['tanggal_selesai', 'Selesai'],
      ['aktif', 'Status']
    ];
  } else if (entity === 'semester') {
    columns = [
      ['nama_semester', 'Semester'],
      ['nama_tahun_pelajaran', 'Tahun Pelajaran'],
      ['tanggal_mulai', 'Mulai'],
      ['tanggal_selesai', 'Selesai'],
      ['aktif', 'Status']
    ];
  } else if (entity === 'kelas') {
    columns = [
      ['nama_kelas', 'Nama Kelas'],
      ['tingkat', 'Tingkat'],
      ['wali_kelas', 'Wali Kelas'],
      ['nama_tahun_pelajaran', 'Tahun Pelajaran'],
      ['aktif', 'Status']
    ];
  } else {
    columns = [
      ['nis', 'NIS'],
      ['nisn', 'NISN'],
      ['nama', 'Nama Siswa'],
      ['jenis_kelamin', 'L/P'],
      ['nama_kelas', 'Kelas'],
      ['nama_tahun_pelajaran', 'Tahun Pelajaran'],
      ['status', 'Status']
    ];
  }

  const rows = items.map(function(item) {
    const cells = columns.map(function(column) {
      const key = column[0];
      let value = item[key];

      if (key === 'aktif') {
        value = item.aktif === true || String(item.aktif).toLowerCase() === 'true'
          ? '<span class="m6-status active">Aktif</span>'
          : '<span class="m6-status inactive">Nonaktif</span>';
      } else if (key === 'status') {
        const status = String(value || '').toLowerCase();
        const cls = status === 'aktif' ? 'active' : 'inactive';
        value = `<span class="m6-status ${cls}">${escapeHtml(value || '-')}</span>`;
      } else {
        value = escapeHtml(value || '-');
      }

      return `<td>${value}</td>`;
    }).join('');

    const itemLabel = item.nama || item.nama_kelas || item.nama_semester || item.nama_tahun_pelajaran || item.nis || '';

    const actions = M6_STATE.canWrite ? `
      <td class="m6-actions">
        <button type="button" title="Edit" data-m6-action="edit" data-id="${escapeHtml(item.id)}">
          <i class="bi bi-pencil-square"></i>
        </button>
        <button type="button" title="Hapus" class="danger"
          data-m6-action="delete"
          data-id="${escapeHtml(item.id)}"
          data-label="${escapeHtml(itemLabel)}">
          <i class="bi bi-trash3"></i>
        </button>
      </td>
    ` : '';

    return `<tr>${cells}${actions}</tr>`;
  }).join('');

  const headers = columns.map(column => `<th>${column[1]}</th>`).join('');

  target.innerHTML = `
    <div class="m6-table-card">
      <div class="m6-table-scroll">
        <table class="m6-table">
          <thead><tr>${headers}${M6_STATE.canWrite ? '<th>Aksi</th>' : ''}</tr></thead>
          <tbody>
            ${rows || `<tr><td colspan="${columns.length + (M6_STATE.canWrite ? 1 : 0)}">
              <div class="m6-empty">
                <i class="bi bi-inbox"></i>
                <p>Belum ada data yang ditampilkan.</p>
              </div>
            </td></tr>`}
          </tbody>
        </table>
      </div>
      <div class="m6-pagination">
        <span>Menampilkan ${items.length} dari ${pagination.total || 0} data</span>
        <div>
          <button type="button" ${pagination.page <= 1 ? 'disabled' : ''}
            data-m6-page="${(pagination.page || 1) - 1}">
            <i class="bi bi-chevron-left"></i>
          </button>
          <span>Halaman ${pagination.page || 1} / ${pagination.totalPages || 1}</span>
          <button type="button" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}
            data-m6-page="${(pagination.page || 1) + 1}">
            <i class="bi bi-chevron-right"></i>
          </button>
        </div>
      </div>
    </div>
  `;

  if (!target.dataset.m6Delegated) {
    target.dataset.m6Delegated = '1';
    target.addEventListener('click', function(ev) {
      const pageBtn = ev.target.closest('[data-m6-page]');
      if (pageBtn && !pageBtn.disabled) {
        changeM6Page(pageBtn.dataset.m6Page);
        return;
      }

      const actBtn = ev.target.closest('[data-m6-action]');
      if (!actBtn) return;

      const action = actBtn.dataset.m6Action;
      const id = actBtn.dataset.id || '';
      if (action === 'edit') {
        editM6Item(id);
      } else if (action === 'delete') {
        removeM6Item(id, actBtn.dataset.label || '');
      }
    });
  }
}

function changeM6Page(page) {
  M6_STATE.page = Math.max(1, Number(page) || 1);
  loadM6Data();
}

function editM6Item(id) {
  const item = M6_STATE.items.find(row => String(row.id) === String(id));
  if (!item) {
    showToast('Data tidak ditemukan.', 'error');
    return;
  }
  openM6Form(item);
}

function m6SelectOptions(items, selected, placeholder, labelField) {
  const options = (items || []).map(item => {
    const value = String(item.id);
    const label = item[labelField] || item.nama || item.name || value;
    return `<option value="${escapeHtml(value)}" ${value === String(selected || '') ? 'selected' : ''}>
      ${escapeHtml(label)}
    </option>`;
  }).join('');

  return `<option value="">${placeholder}</option>${options}`;
}

function m6Field(label, name, value, type, required, extra) {
  const requiredAttr = required ? 'required' : '';
  const val = escapeHtml(value || '');

  if (type === 'textarea') {
    return `
      <label class="m6-field">
        <span>${label}${required ? ' *' : ''}</span>
        <textarea name="${name}" ${requiredAttr}>${val}</textarea>
      </label>
    `;
  }

  return `
    <label class="m6-field">
      <span>${label}${required ? ' *' : ''}</span>
      <input type="${type || 'text'}" name="${name}" value="${val}" ${requiredAttr} ${extra || ''}>
    </label>
  `;
}

function openM6Form(item) {
  if (!M6_STATE.canWrite) return;

  const entity = M6_STATE.entity;
  const data = item || {};
  const refs = M6_STATE.references || {};
  const active = data.aktif === undefined ? true :
    (data.aktif === true || String(data.aktif).toLowerCase() === 'true');

  let fields = '';

  if (entity === 'tahun') {
    fields = `
      ${m6Field('Nama Tahun Pelajaran', 'nama_tahun_pelajaran', data.nama_tahun_pelajaran, 'text', true, 'placeholder="Contoh: 2026/2027"')}
      ${m6Field('Tanggal Mulai', 'tanggal_mulai', data.tanggal_mulai, 'date', true)}
      ${m6Field('Tanggal Selesai', 'tanggal_selesai', data.tanggal_selesai, 'date', true)}
      ${m6ActiveField(active)}
    `;
  }

  if (entity === 'semester') {
    fields = `
      <label class="m6-field"><span>Tahun Pelajaran *</span>
        <select name="tahun_pelajaran_id" required>
          ${m6SelectOptions((refs.tahun || []).filter(x => x.aktif || x.id === data.tahun_pelajaran_id), data.tahun_pelajaran_id, 'Pilih tahun pelajaran', 'nama')}
        </select>
      </label>
      <label class="m6-field"><span>Semester *</span>
        <select name="nama_semester" required>
          <option value="">Pilih semester</option>
          <option value="Ganjil" ${data.nama_semester === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
          <option value="Genap" ${data.nama_semester === 'Genap' ? 'selected' : ''}>Genap</option>
        </select>
      </label>
      ${m6Field('Tanggal Mulai', 'tanggal_mulai', data.tanggal_mulai, 'date', true)}
      ${m6Field('Tanggal Selesai', 'tanggal_selesai', data.tanggal_selesai, 'date', true)}
      ${m6ActiveField(active)}
    `;
  }

  if (entity === 'kelas') {
    fields = `
      ${m6Field('Nama Kelas', 'nama_kelas', data.nama_kelas, 'text', true, 'placeholder="Contoh: 7A"')}
      <label class="m6-field"><span>Tingkat *</span>
        <select name="tingkat" required>
          <option value="">Pilih tingkat</option>
          ${['7','8','9'].map(x => `<option value="${x}" ${String(data.tingkat) === x ? 'selected' : ''}>${x}</option>`).join('')}
        </select>
      </label>
      ${m6Field('Wali Kelas', 'wali_kelas', data.wali_kelas, 'text', false)}
      <label class="m6-field"><span>Tahun Pelajaran *</span>
        <select name="tahun_pelajaran_id" required>
          ${m6SelectOptions((refs.tahun || []).filter(x => x.aktif || x.id === data.tahun_pelajaran_id), data.tahun_pelajaran_id, 'Pilih tahun pelajaran', 'nama')}
        </select>
      </label>
      ${m6ActiveField(active)}
    `;
  }

  if (entity === 'siswa') {
    const currentYear = data.tahun_pelajaran_id || '';
    const classes = (refs.kelas || []).filter(x =>
      (x.aktif || x.id === data.kelas_id) &&
      (!currentYear || x.tahunPelajaranId === currentYear)
    );

    fields = `
      ${m6Field('NIS', 'nis', data.nis, 'text', true)}
      ${m6Field('NISN', 'nisn', data.nisn, 'text', false, 'maxlength="10" inputmode="numeric"')}
      ${m6Field('Nama Lengkap', 'nama', data.nama, 'text', true)}
      <div class="m6-form-row">
        <label class="m6-field"><span>Jenis Kelamin *</span>
          <select name="jenis_kelamin" required>
            <option value="">Pilih</option>
            <option value="L" ${data.jenis_kelamin === 'L' ? 'selected' : ''}>Laki-laki</option>
            <option value="P" ${data.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan</option>
          </select>
        </label>
        ${m6Field('Tempat Lahir', 'tempat_lahir', data.tempat_lahir, 'text', false)}
      </div>
      ${m6Field('Tanggal Lahir', 'tanggal_lahir', data.tanggal_lahir, 'date', false)}
      ${m6Field('Alamat', 'alamat', data.alamat, 'textarea', false)}
      <div class="m6-form-row">
        ${m6Field('Nomor HP', 'no_hp', data.no_hp, 'tel', false)}
        ${m6Field('Email', 'email', data.email, 'email', false)}
      </div>
      <label class="m6-field"><span>Tahun Pelajaran *</span>
        <select name="tahun_pelajaran_id" id="m6StudentYear" required>
          ${m6SelectOptions((refs.tahun || []).filter(x => x.aktif || x.id === data.tahun_pelajaran_id), currentYear, 'Pilih tahun pelajaran', 'nama')}
        </select>
      </label>
      <label class="m6-field"><span>Kelas *</span>
        <select name="kelas_id" id="m6StudentClass" required>
          ${m6SelectOptions(classes, data.kelas_id, 'Pilih kelas', 'nama')}
        </select>
      </label>
      <label class="m6-field"><span>Status *</span>
        <select name="status" required>
          <option value="aktif" ${!data.status || data.status === 'aktif' ? 'selected' : ''}>Aktif</option>
          <option value="lulus" ${data.status === 'lulus' ? 'selected' : ''}>Lulus</option>
          <option value="keluar" ${data.status === 'keluar' ? 'selected' : ''}>Keluar</option>
        </select>
      </label>
    `;
  }

  const container = document.getElementById('m6FormContainer');
  container.innerHTML = `
    <div class="m6-form-card">
      <div class="m6-form-heading">
        <div>
          <h3>${item ? 'Edit' : 'Tambah'} ${M6_LABELS[entity]}</h3>
          <p>Lengkapi informasi pada formulir berikut.</p>
        </div>
        <button type="button" class="m6-close-btn" onclick="closeM6Form()">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
      <form id="m6DataForm">
        <input type="hidden" name="id" value="${escapeHtml(data.id || '')}">
        <div class="m6-form-grid">${fields}</div>
        <div class="m6-form-actions">
          <button type="button" class="m6-secondary-btn" onclick="closeM6Form()">Batal</button>
          <button type="submit" class="m6-primary-btn" id="m6SaveButton">
            <i class="bi bi-check-lg"></i> Simpan Data
          </button>
        </div>
      </form>
    </div>
  `;

  document.getElementById('m6DataForm').addEventListener('submit', submitM6Form);

  if (entity === 'siswa') {
    document.getElementById('m6StudentYear').addEventListener('change', function() {
      const yearId = this.value;
      const filtered = (refs.kelas || []).filter(x =>
        x.aktif && x.tahunPelajaranId === yearId
      );
      document.getElementById('m6StudentClass').innerHTML =
        m6SelectOptions(filtered, '', 'Pilih kelas', 'nama');
    });
  }

  container.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function m6ActiveField(active) {
  return `
    <label class="m6-check-field">
      <input type="checkbox" name="aktif" ${active ? 'checked' : ''}>
      <span>Data aktif</span>
    </label>
  `;
}

function closeM6Form() {
  const container = document.getElementById('m6FormContainer');
  if (container) container.innerHTML = '';
  M6_STATE.editing = null;
}

function submitM6Form(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const button = document.getElementById('m6SaveButton');
  const token = sessionStorage.getItem(AUTH_SESSION_KEY);
  const data = {};

  new FormData(form).forEach((value, key) => {
    data[key] = value;
  });

  const activeInput = form.querySelector('[name="aktif"]');
  if (activeInput) data.aktif = activeInput.checked;

  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';

  google.script.run
    .withSuccessHandler(function(response) {
      button.disabled = false;
      button.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Data';

      if (!response || !response.success) {
        showToast(response?.message || 'Data gagal disimpan.', 'error');
        return;
      }

      showToast(response.message || 'Data berhasil disimpan.', 'success');
      closeM6Form();
      loadM6Data();
    })
    .withFailureHandler(function(error) {
      button.disabled = false;
      button.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Data';
      showToast(error?.message || 'Koneksi gagal saat menyimpan.', 'error');
    })
    .saveMasterData(token, M6_STATE.entity, data);
}

function removeM6Item(id, label) {
  if (!M6_STATE.canWrite) return;

  const message = 'Hapus atau nonaktifkan data "' + label + '"?';
  if (!confirm(message)) return;

  const token = sessionStorage.getItem(AUTH_SESSION_KEY);

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(response?.message || 'Data gagal dihapus.', 'error');
        return;
      }

      showToast(response.message || 'Data berhasil diproses.', 'success');
      loadM6Data();
    })
    .withFailureHandler(function(error) {
      showToast(error?.message || 'Koneksi gagal saat menghapus.', 'error');
    })
    .deleteMasterData(token, M6_STATE.entity, id);
}

/* =========================================
   M7 - QR MANAGEMENT FRONTEND
========================================= */

const M7_STATE = {
  page: 1,
  pageSize: 10,
  search: '',
  filter: 'all',
  data: [],
  pagination: {},
  summary: {},
  loading: false
};

function m7GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function renderQrManagementPage() {
  const container = document.getElementById('pageContent');

  if (!container) {
    showToast('Area konten aplikasi tidak ditemukan.', 'error');
    return;
  }

  container.innerHTML = `
    <div class="m7-page">
      <div class="m7-heading">
        <div>
          <h3>Manajemen QR Code</h3>
          <p>Kelola QR Code identitas siswa untuk presensi.</p>
        </div>
        <button type="button" class="m7-btn m7-btn-primary"
          onclick="m7GenerateMissing()">
          <i class="bi bi-qr-code"></i>
          Buat QR yang Belum Ada
        </button>
      </div>

      <div class="m7-summary" id="m7Summary">
        <div class="m7-skeleton"></div>
        <div class="m7-skeleton"></div>
        <div class="m7-skeleton"></div>
      </div>

      <div class="m7-toolbar">
        <div class="m7-search">
          <i class="bi bi-search"></i>
          <input type="search" id="m7Search"
            placeholder="Cari nama, NIS, NISN, atau kelas..."
            value="${escapeHtml(M7_STATE.search)}"
            oninput="m7SearchChanged(this.value)">
        </div>

        <select id="m7Filter" onchange="m7FilterChanged(this.value)">
          <option value="all">Semua siswa</option>
          <option value="active">Sudah memiliki QR</option>
          <option value="missing">Belum memiliki QR</option>
          <option value="inactive_student">Siswa nonaktif</option>
        </select>

        <button type="button" class="m7-btn m7-btn-light"
          onclick="m7PrintSelected()">
          <i class="bi bi-printer"></i>
          Cetak pilihan
        </button>
      </div>

      <div class="m7-table-wrap" id="m7TableWrap">
        <div class="m7-loading">
          <div class="m7-skeleton m7-skeleton-row"></div>
          <div class="m7-skeleton m7-skeleton-row"></div>
          <div class="m7-skeleton m7-skeleton-row"></div>
        </div>
      </div>

      <div class="m7-pagination" id="m7Pagination"></div>
    </div>

    <div class="m7-modal" id="m7QrModal">
      <div class="m7-modal-card">
        <button type="button" class="m7-modal-close" id="m7CloseModalBtn">
          <i class="bi bi-x-lg"></i>
        </button>
        <div id="m7QrPreview"></div>
      </div>
    </div>
  `;
  const qrModal = document.getElementById('m7QrModal');
  qrModal?.addEventListener('click', m7CloseModal);
  document.getElementById('m7CloseModalBtn')?.addEventListener('click', function() {
    m7CloseModal();
  });

  document.getElementById('m7Filter').value = M7_STATE.filter;
  m7LoadStudents();
}

function m7LoadStudents() {
  if (M7_STATE.loading) return;

  M7_STATE.loading = true;

  const wrap = document.getElementById('m7TableWrap');
  if (wrap) {
    wrap.innerHTML = `
      <div class="m7-loading">
        <div class="m7-skeleton m7-skeleton-row"></div>
        <div class="m7-skeleton m7-skeleton-row"></div>
        <div class="m7-skeleton m7-skeleton-row"></div>
      </div>
    `;
  }

  google.script.run
    .withSuccessHandler(function(response) {
      M7_STATE.loading = false;

      if (!response || !response.success) {
        if (wrap) {
          wrap.innerHTML = `<div class="m7-empty">${escapeHtml(response?.message || 'Gagal memuat data QR.')}</div>`;
        }
        return;
      }

      M7_STATE.data = response.data || [];
      M7_STATE.pagination = response.pagination || {};
      M7_STATE.summary = response.summary || {};

      m7RenderSummary();
      m7RenderTable();
      m7RenderPagination();
    })
    .withFailureHandler(function(error) {
      M7_STATE.loading = false;
      if (wrap) {
        wrap.innerHTML = `<div class="m7-empty">${escapeHtml(error?.message || 'Tidak dapat menghubungi server.')}</div>`;
      }
    })
    .getQrStudentList(m7GetToken(), {
      page: M7_STATE.page,
      pageSize: M7_STATE.pageSize,
      search: M7_STATE.search,
      filter: M7_STATE.filter
    });
}

function m7RenderSummary() {
  const target = document.getElementById('m7Summary');
  if (!target) return;

  const s = M7_STATE.summary;

  target.innerHTML = `
    <div class="m7-summary-card">
      <span>Total Siswa</span>
      <strong>${Number(s.totalSiswa || 0).toLocaleString('id-ID')}</strong>
    </div>
    <div class="m7-summary-card">
      <span>QR Code Aktif</span>
      <strong>${Number(s.totalQrAktif || 0).toLocaleString('id-ID')}</strong>
    </div>
    <div class="m7-summary-card">
      <span>Belum Memiliki QR</span>
      <strong>${Number(s.totalBelumQr || 0).toLocaleString('id-ID')}</strong>
    </div>
  `;
}

function m7RenderTable() {
  const target = document.getElementById('m7TableWrap');
  if (!target) return;

  const isAdmin = M4_CURRENT_USER && M4_CURRENT_USER.role === 'admin';

  if (!M7_STATE.data.length) {
    target.innerHTML = `
      <div class="m7-empty">
        <i class="bi bi-qr-code"></i>
        <strong>Data siswa tidak ditemukan</strong>
        <span>Coba ubah kata pencarian atau filter.</span>
      </div>
    `;
    return;
  }

  let html = `
    <table class="m7-table">
      <thead>
        <tr>
          <th><input type="checkbox" id="m7SelectAll"
            onchange="m7SelectAll(this.checked)"></th>
          <th>No.</th>
          <th>Identitas Siswa</th>
          <th>Kelas</th>
          <th>Status QR</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
  `;

  M7_STATE.data.forEach(function(item, index) {
    const status = item.has_qr
      ? '<span class="m7-status m7-status-active"><i class="bi bi-check-circle"></i> Aktif</span>'
      : '<span class="m7-status m7-status-missing"><i class="bi bi-dash-circle"></i> Belum ada</span>';

    html += `
      <tr>
        <td>
          <input type="checkbox" class="m7-row-check"
            value="${escapeHtml(item.id)}"
            ${item.has_qr ? '' : 'disabled'}>
        </td>
        <td>${((M7_STATE.pagination.page - 1) * M7_STATE.pagination.pageSize) + index + 1}</td>
        <td>
          <div class="m7-student-name">${escapeHtml(item.nama)}</div>
          <div class="m7-student-meta">NIS: ${escapeHtml(item.nis || '-')}</div>
        </td>
        <td>${escapeHtml(item.nama_kelas || '-')}</td>
        <td>${status}</td>
        <td>
          <div class="m7-actions">
            ${
              item.has_qr
                ? `<button type="button" class="m7-icon-btn" title="Lihat QR"
                    data-m7-action="preview" data-id="${escapeHtml(item.id)}">
                    <i class="bi bi-eye"></i>
                  </button>`
                : ''
            }
            ${
              isAdmin
                ? item.has_qr
                  ? `<button type="button" class="m7-icon-btn" title="Terbitkan ulang"
                      data-m7-action="generate" data-id="${escapeHtml(item.id)}" data-force="1">
                      <i class="bi bi-arrow-repeat"></i>
                    </button>
                    <button type="button" class="m7-icon-btn m7-icon-danger" title="Nonaktifkan QR"
                      data-m7-action="revoke" data-qr-id="${escapeHtml(item.qr_id)}">
                      <i class="bi bi-x-circle"></i>
                    </button>`
                  : `<button type="button" class="m7-icon-btn m7-icon-primary" title="Buat QR"
                      data-m7-action="generate" data-id="${escapeHtml(item.id)}" data-force="0">
                      <i class="bi bi-qr-code"></i>
                    </button>`
                : ''
            }
          </div>
        </td>
      </tr>
    `;
  });

  html += '</tbody></table>';
  target.innerHTML = html;

  if (!target.dataset.m7Delegated) {
    target.dataset.m7Delegated = '1';
    target.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-m7-action]');
      if (!btn) return;

      const action = btn.dataset.m7Action;
      if (action === 'preview') {
        m7PreviewQr(btn.dataset.id || '');
      } else if (action === 'generate') {
        m7Generate(btn.dataset.id || '', btn.dataset.force === '1');
      } else if (action === 'revoke') {
        m7Revoke(btn.dataset.qrId || '');
      }
    });
  }
}

function m7RenderPagination() {
  const target = document.getElementById('m7Pagination');
  if (!target) return;

  const p = M7_STATE.pagination;
  const page = Number(p.page || 1);
  const totalPages = Number(p.totalPages || 1);

  target.innerHTML = `
    <span>Menampilkan ${M7_STATE.data.length} dari ${Number(p.total || 0)} siswa</span>
    <div class="m7-page-buttons">
      <button ${page <= 1 ? 'disabled' : ''}
        onclick="m7ChangePage(${page - 1})">
        <i class="bi bi-chevron-left"></i>
      </button>
      <strong>${page} / ${totalPages}</strong>
      <button ${page >= totalPages ? 'disabled' : ''}
        onclick="m7ChangePage(${page + 1})">
        <i class="bi bi-chevron-right"></i>
      </button>
    </div>
  `;
}

let m7SearchTimer = null;

function m7SearchChanged(value) {
  M7_STATE.search = String(value || '');
  M7_STATE.page = 1;

  clearTimeout(m7SearchTimer);
  m7SearchTimer = setTimeout(m7LoadStudents, 350);
}

function m7FilterChanged(value) {
  M7_STATE.filter = value;
  M7_STATE.page = 1;
  m7LoadStudents();
}

function m7ChangePage(page) {
  M7_STATE.page = Math.max(1, Number(page) || 1);
  m7LoadStudents();
}

function m7SelectAll(checked) {
  document.querySelectorAll('.m7-row-check:not(:disabled)')
    .forEach(function(input) {
      input.checked = checked;
    });
}

function m7GetSelectedIds() {
  return Array.from(
    document.querySelectorAll('.m7-row-check:checked')
  ).map(function(input) {
    return input.value;
  });
}

/* =========================================
   GENERATE / REGENERATE QR
========================================= */

function m7Generate(studentId, forceNew) {
  const message = forceNew
    ? 'QR lama akan dinonaktifkan dan diganti dengan QR baru. Lanjutkan?'
    : 'Buat QR Code untuk siswa ini?';

  if (!confirm(message)) return;

  showToast('Sedang memproses QR Code...', 'info');

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(response?.message || 'Gagal membuat QR Code.', 'error');
        return;
      }

      showToast(response.message, 'success');
      m7LoadStudents();

      if (response.data && response.data.payload) {
        m7ShowQrPreview(
          response.data.nama,
          response.data.payload
        );
      }
    })
    .withFailureHandler(function(error) {
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .generateQrForStudent(m7GetToken(), studentId, !!forceNew);
}

function m7GenerateMissing() {
  if (!confirm('Buat QR Code untuk seluruh siswa Aktif yang belum memiliki QR?')) {
    return;
  }

  const button = document.querySelector('.m7-heading .m7-btn-primary');
  if (button) {
    button.disabled = true;
    button.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Memproses...';
  }

  google.script.run
    .withSuccessHandler(function(response) {
      if (button) {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-qr-code"></i> Buat QR yang Belum Ada';
      }

      if (!response || !response.success) {
        showToast(response?.message || 'Gagal membuat QR Code.', 'error');
        return;
      }

      showToast(response.message, 'success');
      M7_STATE.page = 1;
      M7_STATE.filter = 'all';
      const filter = document.getElementById('m7Filter');
      if (filter) filter.value = 'all';
      m7LoadStudents();
    })
    .withFailureHandler(function(error) {
      if (button) {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-qr-code"></i> Buat QR yang Belum Ada';
      }
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .generateMissingQrForStudents(m7GetToken());
}

/* =========================================
   REVOKE QR
========================================= */

function m7Revoke(qrId) {
  if (!confirm('Nonaktifkan QR Code ini? QR yang sudah dinonaktifkan tidak dapat digunakan untuk presensi.')) {
    return;
  }

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(response?.message || 'Gagal menonaktifkan QR.', 'error');
        return;
      }

      showToast(response.message, 'success');
      m7LoadStudents();
    })
    .withFailureHandler(function(error) {
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .revokeQrForStudent(m7GetToken(), qrId);
}

/* =========================================
   QR PREVIEW
========================================= */

function m7PreviewQr(studentId) {
  const item = M7_STATE.data.find(function(row) {
    return String(row.id) === String(studentId);
  });

  if (!item || !item.qr_payload) {
    showToast('QR Code tidak ditemukan.', 'error');
    return;
  }

  m7ShowQrPreview(item.nama, item.qr_payload);
}

function m7ShowQrPreview(name, payload) {
  const target = document.getElementById('m7QrPreview');
  const modal = document.getElementById('m7QrModal');

  if (!target || !modal) return;

  target.innerHTML = `
    <div class="m7-preview-card">
      <div class="m7-preview-brand">SMP QR ATTENDANCE</div>
      <h4>${escapeHtml(name)}</h4>
      <div id="m7QrCanvas" class="m7-qr-canvas"></div>
      <p>QR Code Identitas Siswa</p>
      <small>Simpan kartu ini dan gunakan saat presensi.</small>
      <button type="button" id="m7PrintPreviewBtn"
        class="m7-btn m7-btn-primary">
        <i class="bi bi-printer"></i> Cetak QR
      </button>
    </div>
  `;

  modal.classList.add('show');

  const qrTarget = document.getElementById('m7QrCanvas');

  if (typeof QRCode === 'undefined') {
    qrTarget.innerHTML = '<div class="m7-empty">Library QR Code belum dimuat. Muat ulang halaman.</div>';
    return;
  }

  new QRCode(qrTarget, {
    text: payload,
    width: 220,
    height: 220,
    correctLevel: QRCode.CorrectLevel.H
  });

  document.getElementById('m7PrintPreviewBtn')
    .addEventListener('click', function() {
      m7PrintSingle(payload, name);
    });
}

function m7CloseModal(event) {
  if (event && event.target && event.target.id !== 'm7QrModal') return;
  const modal = document.getElementById('m7QrModal');
  if (modal) modal.classList.remove('show');
}

/* =========================================
   PRINT QR
========================================= */

function m7QrDataUrl(payload) {
  const holder = document.createElement('div');
  holder.style.position = 'absolute';
  holder.style.left = '-10000px';
  document.body.appendChild(holder);

  new QRCode(holder, {
    text: payload,
    width: 220,
    height: 220,
    correctLevel: QRCode.CorrectLevel.H
  });

  const canvas = holder.querySelector('canvas');
  const image = holder.querySelector('img');
  const result = canvas
    ? canvas.toDataURL('image/png')
    : image
      ? image.src
      : '';

  holder.remove();
  return result;
}

function m7PrintSingle(payload, name) {
  const printWindow = window.open('', '_blank');

  if (!printWindow) {
    showToast('Izinkan pop-up browser untuk mencetak QR.', 'warning');
    return;
  }

  const qrImage = m7QrDataUrl(payload);

  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Kartu QR - ${escapeHtml(name)}</title>
      <style>
        body{font-family:Arial,sans-serif;margin:0;padding:25px;display:flex;justify-content:center}
        .card{width:320px;border:2px solid #102a56;border-radius:15px;padding:20px;text-align:center}
        h2{font-size:18px;margin:10px 0;color:#102a56}
        .brand{font-size:11px;font-weight:bold;letter-spacing:1px;color:#64748b}
        img{width:220px;height:220px;display:block;margin:18px auto}
        p{font-size:12px;color:#475569}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="brand">SMP QR ATTENDANCE</div>
        <h2>${escapeHtml(name)}</h2>
        <img src="${qrImage}" alt="QR Code">
        <p>QR Code Identitas Siswa</p>
      </div>
      <script>window.onload=function(){window.print();};<\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function m7PrintSelected() {
  const ids = m7GetSelectedIds();

  if (!ids.length) {
    showToast('Pilih minimal satu siswa yang memiliki QR aktif.', 'warning');
    return;
  }

  if (typeof QRCode === 'undefined') {
    showToast('Library QR Code belum dimuat.', 'error');
    return;
  }

  const printWindow = window.open('', '_blank');

  if (!printWindow) {
    showToast('Izinkan pop-up browser untuk mencetak QR.', 'warning');
    return;
  }

  printWindow.document.open();
  printWindow.document.write('<html><head><title>Mencetak QR Siswa</title></head><body>Menyiapkan kartu QR...</body></html>');
  printWindow.document.close();

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        printWindow.close();
        showToast(response?.message || 'Gagal mengambil data QR.', 'error');
        return;
      }

      const cards = response.data.map(function(item) {
        const qrImage = m7QrDataUrl(item.payload);
        return `
          <div class="card">
            <div class="brand">SMP QR ATTENDANCE</div>
            <h3>${escapeHtml(item.nama)}</h3>
            <div class="meta">NIS: ${escapeHtml(item.nis)} · Kelas: ${escapeHtml(item.kelas)}</div>
            <img src="${qrImage}" alt="QR Code">
            <p>QR Code Identitas Siswa</p>
          </div>
        `;
      }).join('');

      printWindow.document.open();
      printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
          <meta charset="UTF-8">
          <title>Kartu QR Siswa</title>
          <style>
            @page{size:A4;margin:10mm}
            *{box-sizing:border-box}
            body{font-family:Arial,sans-serif;margin:0}
            .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8mm}
            .card{border:1.5px solid #102a56;border-radius:10px;padding:8mm;text-align:center;break-inside:avoid;min-height:90mm}
            .brand{font-size:10px;letter-spacing:1px;font-weight:bold;color:#475569}
            h3{font-size:15px;color:#102a56;margin:8px 0}
            .meta{font-size:10px;color:#64748b}
            img{width:42mm;height:42mm;display:block;margin:5mm auto}
            p{font-size:10px;color:#475569;margin:0}
          </style>
        </head>
        <body>
          <div class="grid">${cards}</div>
          <script>window.onload=function(){window.print();};<\/script>
        </body>
        </html>
      `);
      printWindow.document.close();
    })
    .withFailureHandler(function(error) {
      printWindow.close();
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .getQrPrintData(m7GetToken(), ids);
}

/* =========================================
   M8 - ATTENDANCE SETTINGS FRONTEND
========================================= */

const M8_STATE = {
  types: [],
  settings: [],
  days: [],
  filter: 'all',
  loading: false
};

function renderAttendanceSettingsPage() {
  if (!M4_CURRENT_USER || M4_CURRENT_USER.role !== 'admin') {
    showToast('Hanya Admin yang dapat mengelola pengaturan absensi.', 'error');
    return;
  }

  setPageTitle('Pengaturan Absensi');

  const container = document.getElementById('pageContent');
  if (!container) return;

  container.innerHTML = `
    <div class="m8-page">
      <div class="m8-heading">
        <div>
          <h3>Pengaturan Absensi</h3>
          <p>Atur jenis, jadwal, jam operasional, dan toleransi keterlambatan.</p>
        </div>
        <button class="m8-btn m8-btn-primary" onclick="m8OpenTypeForm()">
          <i class="bi bi-plus-lg"></i> Tambah Jenis
        </button>
      </div>

      <div class="m8-summary" id="m8Summary">
        <div class="m8-skeleton"></div>
        <div class="m8-skeleton"></div>
        <div class="m8-skeleton"></div>
        <div class="m8-skeleton"></div>
      </div>

      <section class="m8-panel">
        <div class="m8-panel-heading">
          <div>
            <h4>Jenis Absensi</h4>
            <p>Kelompok kegiatan yang memiliki jadwal presensi.</p>
          </div>
        </div>
        <div id="m8Types" class="m8-type-grid">
          <div class="m8-skeleton m8-skeleton-type"></div>
          <div class="m8-skeleton m8-skeleton-type"></div>
        </div>
      </section>

      <section class="m8-panel">
        <div class="m8-panel-heading">
          <div>
            <h4>Jadwal Absensi</h4>
            <p>Atur hari, waktu, dan batas toleransi setiap jadwal.</p>
          </div>
          <button class="m8-btn m8-btn-primary" onclick="m8OpenScheduleForm()">
            <i class="bi bi-plus-lg"></i> Tambah Jadwal
          </button>
        </div>

        <div class="m8-filter">
          <select id="m8Filter" onchange="m8ApplyFilter(this.value)">
            <option value="all">Semua jadwal</option>
            <option value="active">Jadwal aktif</option>
            <option value="inactive">Jadwal nonaktif</option>
          </select>
          <button class="m8-btn m8-btn-light" onclick="m8LoadData()">
            <i class="bi bi-arrow-clockwise"></i> Muat ulang
          </button>
        </div>

        <div id="m8ScheduleList">
          <div class="m8-skeleton m8-skeleton-row"></div>
          <div class="m8-skeleton m8-skeleton-row"></div>
        </div>
      </section>
    </div>

    <div class="m8-modal" id="m8Modal">
      <div class="m8-modal-card">
        <div class="m8-modal-header">
          <div>
            <h4 id="m8ModalTitle">Form Pengaturan</h4>
            <p id="m8ModalSubtitle">Lengkapi informasi berikut.</p>
          </div>
          <button type="button" id="m8CloseModalBtn" class="m8-close">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
        <div id="m8ModalBody"></div>
      </div>
    </div>
  `;
  const m8Modal = document.getElementById('m8Modal');
  m8Modal?.addEventListener('click', m8CloseModal);
  document.getElementById('m8CloseModalBtn')?.addEventListener('click', function() {
    m8CloseModal();
  });
}

function m8GetSessionToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function m8LoadData() {
  if (M8_STATE.loading) return;
  M8_STATE.loading = true;

  const target = document.getElementById('m8ScheduleList');
  if (target) {
    target.innerHTML = `
      <div class="m8-skeleton m8-skeleton-row"></div>
      <div class="m8-skeleton m8-skeleton-row"></div>
      <div class="m8-skeleton m8-skeleton-row"></div>
    `;
  }

  google.script.run
    .withSuccessHandler(function(response) {
      M8_STATE.loading = false;

      if (!response || !response.success) {
        if (target) {
          target.innerHTML = `<div class="m8-empty">${escapeHtml(response?.message || 'Gagal mengambil data.')}</div>`;
        }
        return;
      }

      M8_STATE.types = response.types || [];
      M8_STATE.settings = response.settings || [];
      M8_STATE.days = response.days || [];

      m8RenderSummary(response.summary || {});
      m8RenderTypes();
      m8RenderSchedules();
    })
    .withFailureHandler(function(error) {
      M8_STATE.loading = false;
      if (target) {
        target.innerHTML = `<div class="m8-empty">${escapeHtml(error?.message || 'Tidak dapat menghubungi server.')}</div>`;
      }
    })
    .getAttendanceSettings(m8GetSessionToken());
}

function m8RenderSummary(summary) {
  const target = document.getElementById('m8Summary');
  if (!target) return;

  target.innerHTML = `
    <div class="m8-summary-card">
      <span>Total Jenis</span>
      <strong>${Number(summary.totalJenis || 0)}</strong>
    </div>
    <div class="m8-summary-card">
      <span>Jenis Aktif</span>
      <strong>${Number(summary.jenisAktif || 0)}</strong>
    </div>
    <div class="m8-summary-card">
      <span>Total Jadwal</span>
      <strong>${Number(summary.totalJadwal || 0)}</strong>
    </div>
    <div class="m8-summary-card">
      <span>Jadwal Aktif</span>
      <strong>${Number(summary.jadwalAktif || 0)}</strong>
    </div>
  `;
}

function m8RenderTypes() {
  const target = document.getElementById('m8Types');
  if (!target) return;

  if (!M8_STATE.types.length) {
    target.innerHTML = `
      <div class="m8-empty">
        <i class="bi bi-collection"></i>
        <strong>Belum ada jenis absensi</strong>
        <span>Tambahkan jenis absensi terlebih dahulu.</span>
      </div>
    `;
    return;
  }

  target.innerHTML = M8_STATE.types.map(function(item) {
    return `
      <div class="m8-type-card">
        <div class="m8-type-icon">
          <i class="bi bi-calendar-check"></i>
        </div>
        <div class="m8-type-info">
          <strong>${escapeHtml(item.nama)}</strong>
          <small>${escapeHtml(item.kode)} · ${item.aktif ? 'Aktif' : 'Nonaktif'}</small>
          <p>${escapeHtml(item.keterangan || 'Tidak ada keterangan.')}</p>
        </div>
        <div class="m8-type-actions">
          <button type="button" class="m8-icon-btn" title="Edit"
            data-m8-type-action="edit" data-id="${escapeHtml(item.id)}">
            <i class="bi bi-pencil"></i>
          </button>
          <button type="button" class="m8-icon-btn m8-danger" title="Hapus"
            data-m8-type-action="delete" data-id="${escapeHtml(item.id)}">
            <i class="bi bi-trash"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (!target.dataset.m8TypeDelegated) {
    target.dataset.m8TypeDelegated = '1';
    target.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-m8-type-action]');
      if (!btn) return;
      const id = btn.dataset.id || '';
      if (btn.dataset.m8TypeAction === 'edit') {
        m8EditType(id);
      } else if (btn.dataset.m8TypeAction === 'delete') {
        m8DeleteType(id);
      }
    });
  }
}

function m8ApplyFilter(value) {
  M8_STATE.filter = value;
  m8RenderSchedules();
}

function m8RenderSchedules() {
  const target = document.getElementById('m8ScheduleList');
  if (!target) return;

  let rows = M8_STATE.settings.slice();

  if (M8_STATE.filter === 'active') {
    rows = rows.filter(item => item.aktif);
  } else if (M8_STATE.filter === 'inactive') {
    rows = rows.filter(item => !item.aktif);
  }

  if (!rows.length) {
    target.innerHTML = `
      <div class="m8-empty">
        <i class="bi bi-clock-history"></i>
        <strong>Belum ada jadwal</strong>
        <span>Tambahkan jadwal absensi untuk mulai mengatur waktu presensi.</span>
      </div>
    `;
    return;
  }

  target.innerHTML = `
    <div class="m8-schedule-list">
      ${rows.map(function(item) {
        return `
          <article class="m8-schedule-card">
            <div class="m8-schedule-main">
              <div class="m8-schedule-type">${escapeHtml(item.jenis_nama)}</div>
              <h5>${escapeHtml(item.nama_pengaturan)}</h5>
              <div class="m8-days">
                ${item.hari.map(day => `<span>${escapeHtml(day.substring(0,3))}</span>`).join('')}
              </div>
            </div>
            <div class="m8-schedule-time">
              <strong>${escapeHtml(item.jam_mulai)} – ${escapeHtml(item.jam_selesai)}</strong>
              <small>Toleransi ${Number(item.toleransi_menit)} menit</small>
            </div>
            <div class="m8-schedule-status">
              <span class="m8-status ${item.aktif ? 'is-active' : 'is-inactive'}">
                ${item.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <div class="m8-schedule-actions">
              <button type="button" class="m8-icon-btn" title="Edit jadwal"
                data-m8-sched-action="edit" data-id="${escapeHtml(item.id)}">
                <i class="bi bi-pencil"></i>
              </button>
              <button type="button" class="m8-icon-btn m8-danger" title="Hapus jadwal"
                data-m8-sched-action="delete" data-id="${escapeHtml(item.id)}">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;

  if (!target.dataset.m8SchedDelegated) {
    target.dataset.m8SchedDelegated = '1';
    target.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-m8-sched-action]');
      if (!btn) return;
      const id = btn.dataset.id || '';
      if (btn.dataset.m8SchedAction === 'edit') {
        m8EditSchedule(id);
      } else if (btn.dataset.m8SchedAction === 'delete') {
        m8DeleteSchedule(id);
      }
    });
  }
}

/* =========================================
   MODAL
========================================= */

function m8OpenModal(title, subtitle, html) {
  document.getElementById('m8ModalTitle').textContent = title;
  document.getElementById('m8ModalSubtitle').textContent = subtitle;
  document.getElementById('m8ModalBody').innerHTML = html;
  document.getElementById('m8Modal').classList.add('show');
}

function m8CloseModal(event) {
  if (event && event.target && event.target.id !== 'm8Modal') return;
  document.getElementById('m8Modal')?.classList.remove('show');
}

function m8OpenTypeForm(item) {
  item = item || {};

  m8OpenModal(
    item.id ? 'Edit Jenis Absensi' : 'Tambah Jenis Absensi',
    'Masukkan identitas jenis absensi.',
    `
      <form id="m8TypeForm" onsubmit="m8SubmitType(event)">
        <input type="hidden" id="m8TypeId" value="${escapeHtml(item.id || '')}">
        <label class="m8-label">Kode Jenis</label>
        <input class="m8-input" id="m8TypeCode"
          maxlength="20" required
          placeholder="Contoh: SEKOLAH"
          value="${escapeHtml(item.kode || '')}">
        <label class="m8-label">Nama Jenis</label>
        <input class="m8-input" id="m8TypeName"
          maxlength="80" required
          placeholder="Contoh: Absensi Sekolah"
          value="${escapeHtml(item.nama || '')}">
        <label class="m8-label">Keterangan</label>
        <textarea class="m8-input" id="m8TypeDescription"
          rows="3" placeholder="Keterangan tambahan">${escapeHtml(item.keterangan || '')}</textarea>
        <label class="m8-check">
          <input type="checkbox" id="m8TypeActive"
            ${item.id ? (item.aktif ? 'checked' : '') : 'checked'}>
          <span>Jenis absensi aktif</span>
        </label>
        <div class="m8-form-actions">
          <button type="button" class="m8-btn m8-btn-light" onclick="m8CloseModal()">Batal</button>
          <button type="submit" class="m8-btn m8-btn-primary" id="m8TypeSubmit">Simpan Jenis</button>
        </div>
      </form>
    `
  );
}

function m8EditType(id) {
  const item = M8_STATE.types.find(row => String(row.id) === String(id));
  if (item) m8OpenTypeForm(item);
}

function m8SubmitType(event) {
  event.preventDefault();

  const button = document.getElementById('m8TypeSubmit');
  button.disabled = true;
  button.textContent = 'Menyimpan...';

  const data = {
    id: document.getElementById('m8TypeId').value,
    kode: document.getElementById('m8TypeCode').value,
    nama: document.getElementById('m8TypeName').value,
    keterangan: document.getElementById('m8TypeDescription').value,
    aktif: document.getElementById('m8TypeActive').checked
  };

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        button.disabled = false;
        button.textContent = 'Simpan Jenis';
        showToast(response?.message || 'Gagal menyimpan jenis.', 'error');
        return;
      }

      m8CloseModal();
      showToast(response.message, 'success');
      m8LoadData();
    })
    .withFailureHandler(function(error) {
      button.disabled = false;
      button.textContent = 'Simpan Jenis';
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .saveAttendanceType(m8GetSessionToken(), data);
}

function m8DeleteType(id) {
  if (!confirm('Hapus jenis absensi ini? Jenis yang masih digunakan oleh jadwal tidak dapat dihapus.')) return;

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(response?.message || 'Gagal menghapus jenis.', 'error');
        return;
      }
      showToast(response.message, 'success');
      m8LoadData();
    })
    .withFailureHandler(function(error) {
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .deleteAttendanceType(m8GetSessionToken(), id);
}

/* =========================================
   FORM JADWAL
========================================= */

function m8OpenScheduleForm(item) {
  item = item || {};

  const activeTypes = M8_STATE.types.filter(type => type.aktif);

  if (!activeTypes.length) {
    showToast('Buat dan aktifkan minimal satu jenis absensi terlebih dahulu.', 'warning');
    return;
  }

  const selectedDays = item.hari || ['Senin','Selasa','Rabu','Kamis','Jumat'];

  const typeOptions = activeTypes.map(function(type) {
    return `
      <option value="${escapeHtml(type.id)}"
        ${String(item.jenis_absensi_id || '') === String(type.id) ? 'selected' : ''}>
        ${escapeHtml(type.nama)}
      </option>
    `;
  }).join('');

  const dayOptions = M8_STATE.days.map(function(day) {
    return `
      <label class="m8-day-option">
        <input type="checkbox" name="m8Days"
          value="${escapeHtml(day)}"
          ${selectedDays.includes(day) ? 'checked' : ''}>
        <span>${escapeHtml(day)}</span>
      </label>
    `;
  }).join('');

  m8OpenModal(
    item.id ? 'Edit Jadwal Absensi' : 'Tambah Jadwal Absensi',
    'Tentukan jenis absensi, hari aktif, dan waktu pelaksanaan.',
    `
      <form id="m8ScheduleForm" onsubmit="m8SubmitSchedule(event)">
        <input type="hidden" id="m8ScheduleId" value="${escapeHtml(item.id || '')}">

        <label class="m8-label">Jenis Absensi</label>
        <select class="m8-input" id="m8ScheduleType" required>
          <option value="">Pilih jenis absensi</option>
          ${typeOptions}
        </select>

        <label class="m8-label">Nama Pengaturan / Jadwal</label>
        <input class="m8-input" id="m8ScheduleName"
          maxlength="80" required
          placeholder="Contoh: Presensi Pagi"
          value="${escapeHtml(item.nama_pengaturan || '')}">

        <label class="m8-label">Hari Aktif</label>
        <div class="m8-day-grid">${dayOptions}</div>

        <div class="m8-time-grid">
          <div>
            <label class="m8-label">Jam Mulai</label>
            <input type="time" class="m8-input" id="m8Start"
              required value="${escapeHtml(item.jam_mulai || '07:00')}">
          </div>
          <div>
            <label class="m8-label">Jam Selesai</label>
            <input type="time" class="m8-input" id="m8End"
              required value="${escapeHtml(item.jam_selesai || '08:00')}">
          </div>
        </div>

        <label class="m8-label">Toleransi Keterlambatan (menit)</label>
        <input type="number" class="m8-input" id="m8Tolerance"
          min="0" max="180" step="1" required
          value="${Number.isFinite(Number(item.toleransi_menit)) ? Number(item.toleransi_menit) : 0}">
        <small class="m8-help">Contoh: jam mulai 07.00 dan toleransi 10 menit, batas tepat waktu adalah 07.10.</small>

        <label class="m8-check">
          <input type="checkbox" id="m8ScheduleActive"
            ${item.id ? (item.aktif ? 'checked' : '') : 'checked'}>
          <span>Jadwal absensi aktif</span>
        </label>

        <div class="m8-form-actions">
          <button type="button" class="m8-btn m8-btn-light" onclick="m8CloseModal()">Batal</button>
          <button type="submit" class="m8-btn m8-btn-primary" id="m8ScheduleSubmit">Simpan Jadwal</button>
        </div>
      </form>
    `
  );
}

function m8EditSchedule(id) {
  const item = M8_STATE.settings.find(row => String(row.id) === String(id));
  if (item) m8OpenScheduleForm(item);
}

function m8SubmitSchedule(event) {
  event.preventDefault();

  const button = document.getElementById('m8ScheduleSubmit');
  button.disabled = true;
  button.textContent = 'Menyimpan...';

  const days = Array.from(
    document.querySelectorAll('input[name="m8Days"]:checked')
  ).map(input => input.value);

  const data = {
    id: document.getElementById('m8ScheduleId').value,
    jenis_absensi_id: document.getElementById('m8ScheduleType').value,
    nama_pengaturan: document.getElementById('m8ScheduleName').value,
    hari: days,
    jam_mulai: document.getElementById('m8Start').value,
    jam_selesai: document.getElementById('m8End').value,
    toleransi_menit: document.getElementById('m8Tolerance').value,
    aktif: document.getElementById('m8ScheduleActive').checked
  };

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        button.disabled = false;
        button.textContent = 'Simpan Jadwal';
        showToast(response?.message || 'Gagal menyimpan jadwal.', 'error');
        return;
      }

      m8CloseModal();
      showToast(response.message, 'success');
      m8LoadData();
    })
    .withFailureHandler(function(error) {
      button.disabled = false;
      button.textContent = 'Simpan Jadwal';
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .saveAttendanceSchedule(m8GetSessionToken(), data);
}

function m8DeleteSchedule(id) {
  if (!confirm('Hapus jadwal ini? Jika sudah memiliki riwayat absensi, jadwal hanya boleh dinonaktifkan.')) return;

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        showToast(response?.message || 'Gagal menghapus jadwal.', 'error');
        return;
      }
      showToast(response.message, 'success');
      m8LoadData();
    })
    .withFailureHandler(function(error) {
      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .deleteAttendanceSchedule(m8GetSessionToken(), id);
}

/* =========================================
   M9 - OFFLINE / RETRY QUEUE CONFIG
========================================= */
const M9_STATE = {
  scanner: null,
  libraryLoading: false,
  libraryReady: false,
  scanning: false,
  processing: false,
  schedules: [],
  recent: [],
  selectedSchedule: '',
  lastResult: null,
  currentDate: '',
  queue: [],
  failedQueue: [],
  draining: false,
  retryTimer: null,
  seenInSession: new Set(),
  pendingCount: 0
};

const M9_QUEUE_CONFIG = {
  STORAGE_KEY: 'SMPQR_M9_QUEUE_V1',
  MAX_RETRIES: 3,
  BASE_BACKOFF_MS: 1200,
  MAX_BACKOFF_MS: 8000,
  MAX_FAILED_ITEMS: 100
};

function m9GetQueueStorageKey_() {
  const token = m9GetToken();
  const suffix = token ? token.slice(-12) : 'guest';
  return `${M9_QUEUE_CONFIG.STORAGE_KEY}_${suffix}`;
}

function m9SaveQueueStorage_() {
  try {
    const payload = {
      queue: Array.isArray(M9_STATE.queue) ? M9_STATE.queue : [],
      failed: Array.isArray(M9_STATE.failedQueue) ? M9_STATE.failedQueue : []
    };
    localStorage.setItem(m9GetQueueStorageKey_(), JSON.stringify(payload));
  } catch (err) {
    console.warn('[M9 QUEUE] Gagal menyimpan ke localStorage:', err);
  }
}

function m9LoadQueueStorage_() {
  M9_STATE.queue = [];
  M9_STATE.failedQueue = [];

  try {
    const raw = localStorage.getItem(m9GetQueueStorageKey_());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.queue)) {
      M9_STATE.queue = parsed.queue.filter(function(j) {
        return j && j.payload && j.scheduleId;
      });
    }
    if (Array.isArray(parsed.failed)) {
      M9_STATE.failedQueue = parsed.failed.filter(function(j) {
        return j && j.payload && j.scheduleId;
      });
    }
  } catch (err) {
    console.warn('[M9 QUEUE] Gagal membaca localStorage:', err);
  }
}

function m9ClearRetryTimer_() {
  if (M9_STATE.retryTimer) {
    clearTimeout(M9_STATE.retryTimer);
    M9_STATE.retryTimer = null;
  }
}

function m9CalcBackoffMs_(attempt) {
  const exp = Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * 350);
  return Math.min(
    M9_QUEUE_CONFIG.MAX_BACKOFF_MS,
    M9_QUEUE_CONFIG.BASE_BACKOFF_MS * exp + jitter
  );
}

function m9UpdateQueueBadge_() {
  const el = document.getElementById('m9ScheduleInfo');
  if (!el) return;

  const selected = M9_STATE.schedules.find(function(item) {
    return String(item.id) === String(M9_STATE.selectedSchedule);
  });

  const base = selected
    ? (
        selected.jenis_nama + ' • ' +
        selected.jam_mulai + ' sampai ' +
        selected.jam_selesai +
        ' • Toleransi ' + selected.toleransi_menit + ' menit'
      )
    : 'Pilih sesi absensi sebelum memulai scanner.';

  const pending = (Array.isArray(M9_STATE.queue) ? M9_STATE.queue.length : 0) + (M9_STATE.draining ? 1 : 0);
  const failed = Array.isArray(M9_STATE.failedQueue) ? M9_STATE.failedQueue.length : 0;
  M9_STATE.pendingCount = pending;

  const parts = [base];
  if (pending > 0) parts.push('Antrean kirim: ' + pending);
  if (failed > 0) parts.push('Gagal kirim: ' + failed);
  el.textContent = parts.join(' • ');
}

function m9RenderFailedQueuePanel_() {
  const wrap = document.getElementById('m9FailedQueueWrap');
  if (!wrap) return;

  const failed = M9_STATE.failedQueue || [];
  const pending = (M9_STATE.queue ? M9_STATE.queue.length : 0) + (M9_STATE.draining ? 1 : 0);

  if (!failed.length && pending === 0) {
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  const rowsHtml = failed.slice(0, 6).map(function(job) {
    const jam = escapeHtml((job.scanMeta && job.scanMeta.time) || '--:--:--');
    const errTxt = escapeHtml(job.lastError || 'Koneksi terputus');
    const retries = Number(job.attempts || 0);
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#fff;border:1px solid #fecaca;font-size:12px;">
        <div style="min-width:0;">
          <strong style="color:#991b1b;">${jam}</strong>
          <span style="color:#64748b;"> • percobaan ${retries}/${M9_QUEUE_CONFIG.MAX_RETRIES}</span>
          <div style="color:#7f1d1d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${errTxt}</div>
        </div>
        <button type="button" class="m9-btn-secondary" style="padding:4px 8px;font-size:11px;white-space:nowrap;"
          data-m9-retry-id="${escapeHtml(job.jobId)}">
          Ulangi
        </button>
      </div>
    `;
  }).join('');

  wrap.hidden = false;
  wrap.innerHTML = `
    <div style="margin-top:12px;padding:10px 12px;border-radius:10px;border:1px solid #fca5a5;background:#fef2f2;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:${failed.length ? '8px' : '0'};">
        <strong style="font-size:12px;color:#991b1b;">
          <i class="bi bi-exclamation-octagon-fill"></i>
          ${failed.length} Gagal Kirim${pending > 0 ? ' • ' + pending + ' Menunggu Sinkron' : ''}
        </strong>
        <div style="display:flex;gap:6px;">
          <button type="button" class="m9-btn-primary" style="padding:4px 10px;font-size:12px;" id="m9RetryAllBtn">
            <i class="bi bi-arrow-repeat"></i> Proses Ulang
          </button>
          <button type="button" class="m9-btn-secondary" style="padding:4px 10px;font-size:12px;" id="m9ClearFailedBtn">
            Bersihkan
          </button>
        </div>
      </div>
      ${rowsHtml}
      ${failed.length > 6 ? `<div style="font-size:11px;color:#991b1b;margin-top:6px;">+${failed.length - 6} item gagal lainnya</div>` : ''}
    </div>
  `;

  if (!wrap.dataset.m9QueueDelegated) {
    wrap.dataset.m9QueueDelegated = '1';
    wrap.addEventListener('click', function(ev) {
      if (ev.target.closest('#m9RetryAllBtn')) {
        m9RetryFailedQueue();
        return;
      }
      if (ev.target.closest('#m9ClearFailedBtn')) {
        M9_STATE.failedQueue = [];
        m9SaveQueueStorage_();
        m9UpdateQueueBadge_();
        m9RenderFailedQueuePanel_();
        return;
      }
      const singleBtn = ev.target.closest('[data-m9-retry-id]');
      if (singleBtn) {
        m9RetryFailedJob(singleBtn.dataset.m9RetryId || '');
      }
    });
  }
}

function m9RetryFailedJob(jobId) {
  const idx = (M9_STATE.failedQueue || []).findIndex(function(j) {
    return String(j.jobId) === String(jobId);
  });
  if (idx === -1) return;

  const job = M9_STATE.failedQueue.splice(idx, 1)[0];
  job.attempts = 0;
  job.lastError = '';
  job.token = m9GetToken() || job.token;
  M9_STATE.queue.unshift(job);

  m9SaveQueueStorage_();
  m9UpdateQueueBadge_();
  m9RenderFailedQueuePanel_();
  m9DrainQueue_();
}

function m9RetryFailedQueue() {
  if (!M9_STATE.failedQueue || !M9_STATE.failedQueue.length) return;

  const token = m9GetToken();
  const moved = M9_STATE.failedQueue.splice(0, M9_STATE.failedQueue.length).map(function(job) {
    job.attempts = 0;
    job.lastError = '';
    job.token = token || job.token;
    return job;
  });

  M9_STATE.queue = moved.concat(M9_STATE.queue || []);
  m9SaveQueueStorage_();
  m9UpdateQueueBadge_();
  m9RenderFailedQueuePanel_();
  m9DrainQueue_();
}

function m9MoveToFailedQueue_(job, errorMsg) {
  job.lastError = errorMsg || 'Gagal mengirim ke server.';
  M9_STATE.failedQueue.unshift(job);
  if (M9_STATE.failedQueue.length > M9_QUEUE_CONFIG.MAX_FAILED_ITEMS) {
    M9_STATE.failedQueue = M9_STATE.failedQueue.slice(0, M9_QUEUE_CONFIG.MAX_FAILED_ITEMS);
  }
  m9SaveQueueStorage_();
  m9RenderFailedQueuePanel_();
}

/* =========================================
   M9 - QR SCANNER FRONTEND
========================================= */

function m9GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function m9SyncHolidayWarning_(dateStr) {
  const targetDate = dateStr || M9_STATE.currentDate || '';
  if (!targetDate || typeof syncHolidaySoftWarning !== 'function') return;

  const applyWarning = function() {
    syncHolidaySoftWarning({
      scope: 'm9',
      dateStr: targetDate,
      containerId: 'm9HolidayWarning',
      toastOnce: true
    });
  };

  if (
    typeof HC_STATE !== 'undefined' &&
    !Array.isArray(HC_STATE.items) &&
    !HC_STATE._fetching &&
    typeof getHolidayCalendarList === 'function'
  ) {
    HC_STATE._fetching = true;
    HC_STATE.items = [];
    const token = m9GetToken();
    if (token && typeof google !== 'undefined' && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(res) {
          HC_STATE._fetching = false;
          if (res && res.success && Array.isArray(res.items)) {
            HC_STATE.items = res.items;
          }
          applyWarning();
        })
        .withFailureHandler(function() {
          HC_STATE._fetching = false;
          applyWarning();
        })
        .getHolidayCalendarList(token, { status: 'aktif' });
      return;
    }
    HC_STATE._fetching = false;
  }

  applyWarning();
}

function renderScannerPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;

  const role = String(
    M4_CURRENT_USER && M4_CURRENT_USER.role || ''
  ).toLowerCase();

  if (!['admin', 'operator'].includes(role)) {
    content.innerHTML = `
      <div class="m9-empty">
        <i class="bi bi-shield-lock"></i>
        <h3>Akses Ditolak</h3>
        <p>Scanner hanya dapat digunakan oleh Admin dan Operator.</p>
      </div>
    `;
    return;
  }

  m9ClearRetryTimer_();
  M9_STATE.scanner = null;
  M9_STATE.scanning = false;
  M9_STATE.processing = false;
  M9_STATE.schedules = [];
  M9_STATE.recent = [];
  M9_STATE.selectedSchedule = '';
  M9_STATE.lastResult = null;
  M9_STATE.currentDate = '';
  M9_STATE.draining = false;

  m9LoadQueueStorage_();
  M9_STATE.pendingCount = M9_STATE.queue.length;

  if (typeof HOLIDAY_TOAST_CACHE !== 'undefined') {
    HOLIDAY_TOAST_CACHE.m9 = '';
  }
  if (M9_STATE.seenInSession && typeof M9_STATE.seenInSession.clear === 'function') {
    M9_STATE.seenInSession.clear();
  } else {
    M9_STATE.seenInSession = new Set();
  }

  const holidayBannerHtml = typeof hcRenderBannerHtml === 'function'
    ? hcRenderBannerHtml('m9HolidayBanner')
    : '<div class="hc-banner" id="m9HolidayBanner"><i class="bi bi-calendar-x-fill"></i><div><strong id="m9HolidayBannerTitle">Sedang Libur</strong><span id="m9HolidayBannerDesc"></span></div></div>';

  content.innerHTML = `
    <div class="m9-page">

      <div class="m9-heading">
        <div>
          <span class="m9-eyebrow">M9 • PEMINDAIAN</span>
          <h2>Scanner QR Absensi</h2>
          <p>Pindai QR Code siswa untuk mencatat kehadiran.</p>
        </div>
        <button type="button" class="m9-refresh" id="m9Refresh">
          <i class="bi bi-arrow-clockwise"></i>
          Muat Ulang
        </button>
      </div>

      ${holidayBannerHtml}
      <div id="m9HolidayWarning" hidden></div>

      <div class="m9-info-grid">
        <div class="m9-info-card">
          <span>Tanggal</span>
          <strong id="m9Date">Memuat...</strong>
        </div>
        <div class="m9-info-card">
          <span>Waktu Server</span>
          <strong id="m9Time">--:--:--</strong>
        </div>
        <div class="m9-info-card">
          <span>Status Kamera</span>
          <strong id="m9CameraStatus">
            <i class="bi bi-camera-video-off"></i> Belum aktif
          </strong>
        </div>
      </div>

      <div class="m9-main-grid">

        <section class="m9-panel">
          <div class="m9-panel-heading">
            <div>
              <h3><i class="bi bi-qr-code-scan"></i> Pemindaian QR</h3>
              <p>Pilih sesi sebelum mengaktifkan kamera.</p>
            </div>
            <span class="m9-live-badge">
              <span></span> SCANNER
            </span>
          </div>

          <div class="m9-schedule-control">
            <label for="m9Schedule">Sesi Absensi</label>
            <select id="m9Schedule" class="m9-select" disabled>
              <option value="">Memuat jadwal...</option>
            </select>
            <small id="m9ScheduleInfo">
              Jadwal aktif akan ditampilkan di sini.
            </small>
          </div>

          <div class="m9-camera-wrap">
            <div id="m9Reader"></div>
            <div class="m9-camera-placeholder" id="m9CameraPlaceholder">
              <i class="bi bi-camera-video"></i>
              <strong>Kamera belum diaktifkan</strong>
              <span>Tekan tombol Mulai Scanner untuk membuka kamera.</span>
            </div>
          </div>

          <div class="m9-camera-actions">
            <button type="button" id="m9Start" class="m9-btn-primary">
              <i class="bi bi-camera-video"></i>
              Mulai Scanner
            </button>
            <button type="button" id="m9Stop" class="m9-btn-secondary" disabled>
              <i class="bi bi-stop-circle"></i>
              Hentikan
            </button>
          </div>

          <div class="m9-camera-note">
            <i class="bi bi-info-circle"></i>
            Izinkan akses kamera pada browser. Gunakan HTTPS atau URL Web App
            Google Apps Script.
          </div>
        </section>

        <section class="m9-panel">
          <div class="m9-panel-heading">
            <div>
              <h3><i class="bi bi-person-check"></i> Hasil Pemindaian</h3>
              <p>Informasi absensi siswa yang terakhir dipindai.</p>
            </div>
          </div>

          <div id="m9Result" class="m9-result-empty">
            <div class="m9-result-icon">
              <i class="bi bi-qr-code"></i>
            </div>
            <strong>Menunggu QR Code</strong>
            <span>Hasil pemindaian akan muncul di bagian ini.</span>
          </div>

          <div id="m9FailedQueueWrap" hidden></div>

          <div class="m9-recent-heading">
            <h3>Scan Terbaru</h3>
            <button type="button" id="m9ReloadRecent">
              <i class="bi bi-arrow-repeat"></i>
            </button>
          </div>

          <div id="m9Recent" class="m9-recent-list">
            <div class="m9-skeleton-row"></div>
            <div class="m9-skeleton-row"></div>
            <div class="m9-skeleton-row"></div>
          </div>
        </section>

      </div>
    </div>
  `;

  document.getElementById('m9Refresh')
    .addEventListener('click', m9LoadData);

  document.getElementById('m9ReloadRecent')
    .addEventListener('click', function() { m9LoadRecent(false); });

  document.getElementById('m9Start')
    .addEventListener('click', m9StartScanner);

  document.getElementById('m9Stop')
    .addEventListener('click', m9StopScanner);

  document.getElementById('m9Schedule')
    .addEventListener('change', function() {
      M9_STATE.selectedSchedule = this.value;
      M9_STATE.seenInSession = new Set();
      m9RenderScheduleInfo();
      m9UpdateQueueBadge_();
      m9SyncHolidayWarning_();
    });

  m9RenderFailedQueuePanel_();
  m9LoadData();
}

/* =========================================
   LOAD DATA
========================================= */

function m9LoadData() {
  const refreshButton = document.getElementById('m9Refresh');

  if (refreshButton) {
    refreshButton.disabled = true;
    refreshButton.innerHTML =
      '<span class="spinner-border spinner-border-sm"></span>';
  }

  google.script.run
    .withSuccessHandler(function(response) {
      if (refreshButton) {
        refreshButton.disabled = false;
        refreshButton.innerHTML =
          '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }

      if (!response || !response.success) {
        showToast(
          response?.message || 'Gagal memuat data scanner.',
          'error'
        );
        return;
      }

      M9_STATE.currentDate = response.date || '';
      M9_STATE.schedules = response.schedules || [];
      M9_STATE.recent = response.recent || [];

      const dateEl = document.getElementById('m9Date');
      const timeEl = document.getElementById('m9Time');
      if (dateEl) dateEl.textContent = m9FormatDate(response.date);
      if (timeEl) timeEl.textContent = response.time || '--:--:--';

      if (typeof hcCheckHolidayForPage === 'function') {
        hcCheckHolidayForPage('m9HolidayBanner', response.date || '', '');
      }

      m9RenderSchedules();
      m9UpdateQueueBadge_();
      m9RenderRecent();
    })
    .withFailureHandler(function(error) {
      if (refreshButton) {
        refreshButton.disabled = false;
        refreshButton.innerHTML =
          '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }

      showToast(error?.message || 'Kesalahan server.', 'error');
    })
    .getScannerBootstrap(m9GetToken());
}

function m9FormatDate(value) {
  if (!value) return '-';

  const parts = String(value).split('-');
  if (parts.length !== 3) return value;

  return parts[2] + '/' + parts[1] + '/' + parts[0];
}

function m9RenderSchedules() {
  const select = document.getElementById('m9Schedule');
  if (!select) return;

  if (!M9_STATE.schedules.length) {
    select.innerHTML = '<option value="">Tidak ada jadwal aktif hari ini</option>';
    select.disabled = true;
    M9_STATE.selectedSchedule = '';
    m9RenderScheduleInfo();
    return;
  }

  select.disabled = false;

  select.innerHTML = `
    <option value="">-- Pilih Sesi Absensi --</option>
    ${M9_STATE.schedules.map(function(item) {
      const label =
        item.jenis_nama + ' • ' +
        item.nama_pengaturan + ' (' +
        item.jam_mulai + '–' + item.jam_selesai + ')';

      return `
        <option value="${escapeHtml(item.id)}">
          ${escapeHtml(label)}
        </option>
      `;
    }).join('')}
  `;

  M9_STATE.selectedSchedule = '';
  select.value = '';

  m9RenderScheduleInfo();
}

function m9RenderScheduleInfo() {
  const target = document.getElementById('m9ScheduleInfo');
  const selected = M9_STATE.schedules.find(function(item) {
    return String(item.id) === String(M9_STATE.selectedSchedule);
  });

  if (!target) return;

  if (!selected) {
    target.textContent = 'Pilih sesi absensi sebelum memulai scanner.';
    return;
  }

  target.textContent =
    selected.jenis_nama + ' • ' +
    selected.jam_mulai + ' sampai ' +
    selected.jam_selesai +
    ' • Toleransi ' + selected.toleransi_menit + ' menit';
}

/* =========================================
   LOAD LIBRARY
========================================= */

function m9LoadQrLibrary(callback) {
  if (window.Html5Qrcode) {
    M9_STATE.libraryReady = true;
    callback();
    return;
  }

  if (M9_STATE.libraryLoading) {
    const wait = setInterval(function() {
      if (window.Html5Qrcode) {
        clearInterval(wait);
        M9_STATE.libraryReady = true;
        callback();
      }
    }, 200);

    setTimeout(function() {
      clearInterval(wait);
      if (!window.Html5Qrcode) {
        showToast('Library QR Scanner gagal dimuat.', 'error');
      }
    }, 15000);

    return;
  }

  M9_STATE.libraryLoading = true;

  const script = document.createElement('script');
  script.src =
    'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';

  script.onload = function() {
    M9_STATE.libraryLoading = false;
    M9_STATE.libraryReady = true;
    callback();
  };

  script.onerror = function() {
    M9_STATE.libraryLoading = false;
    showToast('Gagal memuat library QR Scanner. Periksa koneksi internet.', 'error');
  };

  document.head.appendChild(script);
}

/* =========================================
   START / STOP CAMERA
========================================= */

function m9StartScanner() {
  if (M9_STATE.scanning) return;

  if (!M9_STATE.selectedSchedule) {
    showToast('Pilih sesi absensi terlebih dahulu.', 'warning');
    return;
  }

  const startButton = document.getElementById('m9Start');
  startButton.disabled = true;
  startButton.innerHTML =
    '<span class="spinner-border spinner-border-sm"></span> Membuka kamera...';

  m9LoadQrLibrary(function() {
    const reader = document.getElementById('m9Reader');
    if (!reader) return;

    const placeholder = document.getElementById('m9CameraPlaceholder');
    if (placeholder) placeholder.style.display = 'none';

    try {
      M9_STATE.scanner = new Html5Qrcode('m9Reader');

      M9_STATE.scanner.start(
        {facingMode: 'environment'},
        {
          fps: 10,
          qrbox: function(width, height) {
            const size = Math.min(width, height, 280);
            return {width: size, height: size};
          },
          aspectRatio: 1
        },
        m9OnQrDecoded,
        function() {
          // Error pembacaan frame diabaikan.
        }
      ).then(function() {
        M9_STATE.scanning = true;

        startButton.disabled = true;
        startButton.innerHTML =
          '<i class="bi bi-camera-video-fill"></i> Kamera Aktif';

        document.getElementById('m9Stop').disabled = false;

        const status = document.getElementById('m9CameraStatus');
        status.innerHTML =
          '<i class="bi bi-camera-video-fill"></i> Aktif';

      }).catch(function(error) {
        M9_STATE.scanner = null;
        M9_STATE.scanning = false;

        if (placeholder) placeholder.style.display = 'flex';

        startButton.disabled = false;
        startButton.innerHTML =
          '<i class="bi bi-camera-video"></i> Mulai Scanner';

        showToast(
          'Kamera tidak dapat dibuka: ' + error,
          'error'
        );
      });

    } catch (error) {
      startButton.disabled = false;
      startButton.innerHTML =
        '<i class="bi bi-camera-video"></i> Mulai Scanner';

      showToast(error.message || 'Gagal mengaktifkan kamera.', 'error');
    }
  });
}

function m9StopScanner() {
  const scanner = M9_STATE.scanner;

  // Pertahankan antrean & failedQueue di memori/localStorage agar bisa diproses ulang
  m9ClearRetryTimer_();
  m9UpdateQueueBadge_();
  m9RenderFailedQueuePanel_();

  if (!scanner) {
    m9ResetCameraUI();
    return;
  }

  scanner.stop()
    .then(function() {
      return scanner.clear();
    })
    .catch(function(error) {
      console.warn('Stop scanner:', error);
    })
    .finally(function() {
      M9_STATE.scanner = null;
      M9_STATE.scanning = false;
      M9_STATE.processing = false;
      m9ResetCameraUI();
    });
}

function m9ResetCameraUI() {
  const startButton = document.getElementById('m9Start');
  const stopButton = document.getElementById('m9Stop');
  const placeholder = document.getElementById('m9CameraPlaceholder');
  const status = document.getElementById('m9CameraStatus');

  if (startButton) {
    startButton.disabled = false;
    startButton.innerHTML =
      '<i class="bi bi-camera-video"></i> Mulai Scanner';
  }

  if (stopButton) stopButton.disabled = true;

  if (placeholder) placeholder.style.display = 'flex';

  if (status) {
    status.innerHTML =
      '<i class="bi bi-camera-video-off"></i> Belum aktif';
  }
}


/* =========================================
   M9 - QR SCANNER OPTIMIZED
========================================= */

const M9_SCAN_CONFIG = {
  NEXT_SCAN_DELAY: 1000,
  ERROR_COOLDOWN: 1200,
  MAX_RECENT: 10
};

function m9GetLocalClock_() {
  const now = new Date();
  const pad = function(n) {
    return String(n).padStart(2, '0');
  };

  return {
    date: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()),
    time: pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds())
  };
}

function m9OnQrDecoded(decodedText) {
  if (!M9_STATE.scanning || M9_STATE.processing) return;
  if (!M9_STATE.selectedSchedule) return;

  const payload = String(decodedText || '').trim();
  if (!payload) return;

  const parts = payload.split('|');
  if (
    parts.length !== 3 ||
    parts[0] !== 'SMPQR' ||
    parts[1] !== '1' ||
    !/^[A-F0-9]{64}$/i.test(parts[2])
  ) {
    M9_STATE.processing = true;
    m9ShowResult(false, 'QR Code tidak valid atau format tidak dikenali.', null);
    m9PlayBeep(false);
    setTimeout(function() {
      M9_STATE.processing = false;
    }, M9_SCAN_CONFIG.ERROR_COOLDOWN);
    return;
  }

  const qrToken = parts[2].toUpperCase();
  const clock = m9GetLocalClock_();
  const sessionKey = [clock.date, M9_STATE.selectedSchedule, qrToken].join('|');

  if (M9_STATE.seenInSession.has(sessionKey)) {
    M9_STATE.processing = true;
    m9ShowResult(false, 'QR ini baru saja dipindai pada sesi ini.', null);
    m9PlayBeep(false);
    setTimeout(function() {
      M9_STATE.processing = false;
    }, M9_SCAN_CONFIG.ERROR_COOLDOWN);
    return;
  }

  M9_STATE.processing = true;
  M9_STATE.seenInSession.add(sessionKey);

  M9_STATE.queue.push({
    jobId: 'm9_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    token: m9GetToken(),
    payload: payload,
    scheduleId: M9_STATE.selectedSchedule,
    sessionKey: sessionKey,
    scanMeta: clock,
    attempts: 0,
    lastError: '',
    startedAt: performance.now()
  });

  m9SaveQueueStorage_();
  m9UpdateQueueBadge_();
  m9RenderFailedQueuePanel_();
  m9PlayBeep(true);

  const result = document.getElementById('m9Result');
  if (result) {
    result.innerHTML = `
      <div class="m9-result-loading">
        <div class="spinner-border"></div>
        <strong>QR terbaca (${escapeHtml(clock.time)}) • Mengirim ke server...</strong>
      </div>
    `;
  }

  m9DrainQueue_();

  setTimeout(function() {
    M9_STATE.processing = false;
  }, M9_SCAN_CONFIG.NEXT_SCAN_DELAY);
}

function m9DrainQueue_() {
  if (M9_STATE.draining || !M9_STATE.queue.length) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    m9UpdateQueueBadge_();
    m9RenderFailedQueuePanel_();
    return;
  }

  m9ClearRetryTimer_();
  M9_STATE.draining = true;

  const job = M9_STATE.queue.shift();
  job.attempts = Number(job.attempts || 0) + 1;
  m9SaveQueueStorage_();
  m9UpdateQueueBadge_();

  let shouldSyncRecent = false;

  function finishSuccessOrReject() {
    M9_STATE.draining = false;
    m9SaveQueueStorage_();
    m9UpdateQueueBadge_();
    m9RenderFailedQueuePanel_();

    if (M9_STATE.queue.length > 0) {
      m9DrainQueue_();
    } else if (shouldSyncRecent) {
      shouldSyncRecent = false;
      m9LoadRecent(true);
    }
  }

  google.script.run
    .withSuccessHandler(function(response) {
      try {
        if (!response) {
          if (job.attempts < M9_QUEUE_CONFIG.MAX_RETRIES) {
            M9_STATE.queue.unshift(job);
            M9_STATE.draining = false;
            m9SaveQueueStorage_();
            m9UpdateQueueBadge_();
            const waitMs = m9CalcBackoffMs_(job.attempts);
            m9ShowResult(false, `Respons kosong. Retry ${job.attempts}/${M9_QUEUE_CONFIG.MAX_RETRIES} dalam ${Math.round(waitMs / 1000)} dtk...`, null);
            M9_STATE.retryTimer = setTimeout(m9DrainQueue_, waitMs);
            return;
          }
          M9_STATE.seenInSession.delete(job.sessionKey);
          m9MoveToFailedQueue_(job, 'Server tidak memberikan respons.');
          m9ShowResult(false, 'Server tidak memberikan respons. Masuk daftar gagal kirim.', null);
        } else if (response.success) {
          const attendance = response.attendance || response.row || response.data || null;
          M9_STATE.lastResult = attendance;
          m9ShowResult(true, response.message || 'Absensi tersimpan.', attendance);

          if (attendance && typeof attendance === 'object') {
            const normalized = Object.assign({}, attendance, {
              nama: attendance.nama || attendance.nama_siswa || 'Siswa',
              kelas: attendance.kelas || attendance.nama_kelas || '-',
              sesi: attendance.sesi || attendance.nama_pengaturan || '-',
              jam: attendance.jam || attendance.waktu || attendance.jam_scan || (job.scanMeta && job.scanMeta.time) || '-',
              status: attendance.status || 'Hadir'
            });
            M9_STATE.recent = [normalized].concat(
              (M9_STATE.recent || []).filter(function(it) {
                return !(it && it.id && normalized.id && String(it.id) === String(normalized.id));
              })
            ).slice(0, M9_SCAN_CONFIG.MAX_RECENT);
            m9RenderRecent();
          }
          shouldSyncRecent = true;
        } else {
          if (!response.duplicate) {
            M9_STATE.seenInSession.delete(job.sessionKey);
          }
          const fallbackAtt = response.attendance || response.row || null;
          m9ShowResult(false, response.message || 'Pemindaian ditolak.', fallbackAtt);
          if (response.duplicate) {
            shouldSyncRecent = true;
          }
        }
      } catch (err) {
        console.error('[M9 SCAN RENDER ERR]', err);
        m9ShowResult(false, (err && err.message) || 'Gagal menampilkan hasil pemindaian.', null);
        shouldSyncRecent = true;
      }

      finishSuccessOrReject();
    })
    .withFailureHandler(function(error) {
      const errMsg = (error && error.message) ? error.message : 'Gagal menghubungi server.';
      console.error('[M9 SCAN ERROR]', { jobId: job.jobId, attempt: job.attempts, error: errMsg });

      if (job.attempts < M9_QUEUE_CONFIG.MAX_RETRIES) {
        M9_STATE.queue.unshift(job);
        M9_STATE.draining = false;
        m9SaveQueueStorage_();
        m9UpdateQueueBadge_();
        const waitMs = m9CalcBackoffMs_(job.attempts);
        m9ShowResult(false, `Koneksi bermasalah. Retry ${job.attempts}/${M9_QUEUE_CONFIG.MAX_RETRIES} dalam ${Math.round(waitMs / 1000)} dtk...`, null);
        M9_STATE.retryTimer = setTimeout(m9DrainQueue_, waitMs);
        return;
      }

      M9_STATE.seenInSession.delete(job.sessionKey);
      m9MoveToFailedQueue_(job, errMsg);
      m9ShowResult(false, errMsg + ' (Masuk daftar gagal kirim, bisa diproses ulang).', null);
      finishSuccessOrReject();
    })
    .recordQrAttendance(
      job.token || m9GetToken(),
      job.payload,
      job.scheduleId,
      job.scanMeta
    );
}

/* =========================================
   RESULT DISPLAY
========================================= */

function m9ShowResult(isSuccess, message, attendance) {
  const target = document.getElementById('m9Result');
  if (!target) return;

  const att = (attendance && typeof attendance === 'object') ? attendance : null;

  if (!att) {
    target.className = 'm9-result-empty';
    target.innerHTML = `
      <div class="m9-result-icon" style="background:${isSuccess ? '#dcfce7' : '#fee2e2'}; color:${isSuccess ? '#166534' : '#991b1b'};">
        <i class="bi ${isSuccess ? 'bi-check-circle' : 'bi-exclamation-triangle'}"></i>
      </div>
      <strong>${escapeHtml(isSuccess ? 'Berhasil' : 'Peringatan')}</strong>
      <span>${escapeHtml(message || '')}</span>
    `;
    return;
  }

  const nama = escapeHtml(att.nama || att.nama_siswa || 'Siswa');
  const kelas = escapeHtml(att.kelas || att.nama_kelas || '-');
  const waktu = escapeHtml(m9FormatDisplayTime_(att.jam || att.waktu || att.jam_scan));
  const statusRaw = String(att.status || '-');
  const status = escapeHtml(statusRaw);
  const isLate = statusRaw.toLowerCase().includes('terlambat');

  target.className = 'm9-result-card';
  target.innerHTML = `
    <div style="padding:14px; border-radius:12px; border:1px solid ${isSuccess ? '#bbf7d0' : '#fecaca'}; background:${isSuccess ? '#f0fdf4' : '#fef2f2'};">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
        <strong style="font-size:15px; color:#0f172a;">${nama}</strong>
        <span style="padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600; background:${isLate ? '#fef3c7' : '#dcfce7'}; color:${isLate ? '#92400e' : '#166534'};">
          ${status}
        </span>
      </div>
      <div style="font-size:13px; color:#334155; display:grid; gap:4px;">
        <div>Kelas: <strong>${kelas}</strong></div>
        <div>Waktu Absen: <strong>${waktu}</strong></div>
        <div style="color:#64748b; font-size:12px;">${escapeHtml(message || '')}</div>
      </div>
    </div>
  `;
}

/* =========================================
   RECENT LIST
========================================= */

function m9LoadRecent(silent) {
  const target = document.getElementById('m9Recent');

  if (!silent && target) {
    target.innerHTML = `
      <div class="m9-skeleton-row"></div>
      <div class="m9-skeleton-row"></div>
      <div class="m9-skeleton-row"></div>
    `;
  }

  google.script.run
    .withSuccessHandler(function(response) {
      if (!response || !response.success) {
        if (!silent) {
          showToast(response?.message || 'Gagal memuat riwayat.', 'error');
        }
        return;
      }

      M9_STATE.recent = response.data || response.recent || [];
      m9RenderRecent();
    })
    .withFailureHandler(function(error) {
      if (!silent) {
        showToast(error?.message || 'Kesalahan server.', 'error');
      }
    })
    .getRecentAttendanceScans(m9GetToken());
}

function m9RenderRecent() {
  const container = document.getElementById('m9Recent');
  if (!container) return;

  const list = Array.isArray(M9_STATE.recent) ? M9_STATE.recent : [];
  if (!list.length) {
    container.innerHTML = `
      <div class="m9-empty">
        <p>Belum ada data scan terbaru hari ini.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = list.map(function(item, idx) {
    const nama = escapeHtml(item.nama || item.nama_siswa || 'Siswa');
    const kelas = escapeHtml(item.kelas || item.nama_kelas || '-');
    const jam = escapeHtml(m9FormatDisplayTime_(item.jam || item.waktu || item.jam_scan));
    const statusRaw = String(item.status || 'Hadir');
    const status = escapeHtml(statusRaw);
    const isLate = statusRaw.toLowerCase().includes('terlambat');

    return `
      <div class="m9-recent-item" style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border:1px solid #e2e8f0; border-radius:10px; background:#fff; margin-bottom:8px;">
        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
          <span style="min-width:24px; height:24px; border-radius:6px; background:#eff6ff; color:#1d4ed8; font-weight:700; font-size:12px; display:inline-flex; align-items:center; justify-content:center;">
            ${idx + 1}
          </span>
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:14px; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${nama}
            </div>
            <div style="font-size:12px; color:#64748b;">
              Kelas: <strong>${kelas}</strong> • Waktu: <strong>${jam}</strong>
            </div>
          </div>
        </div>
        <span style="padding:4px 10px; border-radius:999px; font-size:12px; font-weight:600; white-space:nowrap; background:${isLate ? '#fef3c7' : '#dcfce7'}; color:${isLate ? '#92400e' : '#166534'};">
          ${status}
        </span>
      </div>
    `;
  }).join('');
}

/* =========================================
   SOUND NOTIFICATION
========================================= */

function m9PlayBeep(success) {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    const audio = new AudioContextClass();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.type = 'sine';
    oscillator.frequency.value = success ? 880 : 330;

    gain.gain.setValueAtTime(0.15, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audio.currentTime + 0.22
    );

    oscillator.start();
    oscillator.stop(audio.currentTime + 0.22);

    oscillator.onended = function() {
      audio.close();
    };
  } catch (error) {
    console.warn('Audio notification:', error);
  }
}

/* Hentikan kamera jika pengguna berpindah halaman */
function m9StopBeforeNavigate() {
  if (typeof M9_STATE === 'undefined') return;
  if (M9_STATE.scanner && M9_STATE.scanning) {
    m9StopScanner();
  }
}

/* =========================================
   MANAJEMEN PENGGUNA (CRUD FRONTEND)
========================================= */

const USER_STATE = {
  items: [],
  filterRole: '',
  search: '',
  editingId: ''
};

function uGetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function renderUsersPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;

  const role = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase();
  if (role !== 'admin') {
    content.innerHTML = `
      <div class="m9-empty">
        <i class="bi bi-shield-lock"></i>
        <h3>Akses Ditolak</h3>
        <p>Menu Manajemen Pengguna hanya dapat diakses oleh Admin.</p>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="m9-page">
      <div class="m9-heading">
        <div>
          <span class="m9-eyebrow">ADMIN • PENGGUNA</span>
          <h2>Manajemen Pengguna</h2>
          <p>Kelola akun Admin, Operator dan BK.</p>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="m9-btn-secondary" id="uRefreshBtn">
            <i class="bi bi-arrow-clockwise"></i> Muat Ulang
          </button>
          <button type="button" class="m9-btn-primary" id="uAddBtn">
            <i class="bi bi-person-plus"></i> Tambah Pengguna
          </button>
        </div>
      </div>

      <section class="m9-panel">
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
          <input type="text" id="uSearch" class="m9-select" style="flex:1; min-width:200px;" placeholder="Cari username, nama, atau email...">
          <select id="uFilterRole" class="m9-select" style="width:180px;">
            <option value="">Semua Role</option>
            <option value="admin">Admin</option>
            <option value="operator">Operator</option>
            <option value="bk">BK</option>
          </select>
        </div>

        <div id="uMessage" style="margin-bottom:10px;"></div>

        <div style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; font-size:14px;">
            <thead>
              <tr style="border-bottom:2px solid #e2e8f0; text-align:left;">
                <th style="padding:10px;">Username</th>
                <th style="padding:10px;">Nama Lengkap</th>
                <th style="padding:10px;">Email</th>
                <th style="padding:10px;">Role</th>
                <th style="padding:10px;">Status</th>
                <th style="padding:10px; text-align:right;">Aksi</th>
              </tr>
            </thead>
            <tbody id="uTableBody">
              <tr><td colspan="6" style="padding:16px; text-align:center;">Memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Modal Form Tambah/Edit -->
      <div id="uModal" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.5); z-index:999; align-items:center; justify-content:center; padding:16px;">
        <div style="background:#fff; border-radius:12px; width:100%; max-width:440px; padding:20px; box-shadow:0 20px 25px -5px rgba(0,0,0,0.2);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
            <h3 id="uModalTitle" style="margin:0;">Tambah Pengguna</h3>
            <button type="button" id="uCloseModal" style="border:none; background:transparent; font-size:20px; cursor:pointer;">&times;</button>
          </div>
          <form id="uForm" style="display:grid; gap:10px;">
            <div>
              <label style="display:block; font-size:13px; margin-bottom:4px;">Username</label>
              <input type="text" id="uUsername" class="m9-select" style="width:100%;" required>
            </div>
            <div>
              <label style="display:block; font-size:13px; margin-bottom:4px;">Nama Lengkap</label>
              <input type="text" id="uNama" class="m9-select" style="width:100%;" required>
            </div>
            <div>
              <label style="display:block; font-size:13px; margin-bottom:4px;">Email</label>
              <input type="email" id="uEmail" class="m9-select" style="width:100%;">
            </div>
            <div>
              <label style="display:block; font-size:13px; margin-bottom:4px;">Role</label>
              <select id="uRole" class="m9-select" style="width:100%;" required>
                <option value="operator">Operator</option>
                <option value="admin">Admin</option>
                <option value="bk">BK</option>
              </select>
            </div>
            <div>
              <label id="uPassLabel" style="display:block; font-size:13px; margin-bottom:4px;">Password</label>
              <input type="password" id="uPassword" class="m9-select" style="width:100%;" minlength="6">
            </div>
            <label style="display:flex; align-items:center; gap:8px; font-size:13px;">
              <input type="checkbox" id="uAktif" checked>
              Akun Aktif
            </label>
            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
              <button type="button" class="m9-btn-secondary" id="uCancelBtn">Batal</button>
              <button type="submit" class="m9-btn-primary" id="uSaveBtn">Simpan</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('uRefreshBtn').addEventListener('click', uLoadUsers);
  document.getElementById('uAddBtn').addEventListener('click', function() { uOpenModal(null); });
  document.getElementById('uCloseModal').addEventListener('click', uCloseModal);
  document.getElementById('uCancelBtn').addEventListener('click', uCloseModal);

  document.getElementById('uSearch').addEventListener('input', function() {
    USER_STATE.search = this.value.trim().toLowerCase();
    uRenderTable();
  });

  document.getElementById('uFilterRole').addEventListener('change', function() {
    USER_STATE.filterRole = this.value;
    uRenderTable();
  });

  document.getElementById('uForm').addEventListener('submit', uHandleSubmit);

  uLoadUsers();
}

function uShowMessage(isSuccess, text) {
  const el = document.getElementById('uMessage');
  if (!el) return;
  el.innerHTML = `<div style="padding:10px 12px; border-radius:8px; font-size:13px; background:${isSuccess ? '#dcfce7' : '#fee2e2'}; color:${isSuccess ? '#166534' : '#991b1b'};">${escapeHtml(text)}</div>`;
  setTimeout(function() {
    if (el) el.innerHTML = '';
  }, 4000);
}

function uLoadUsers() {
  const tbody = document.getElementById('uTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="6" style="padding:16px; text-align:center;">Memuat data pengguna...</td></tr>';
  }

  google.script.run
    .withSuccessHandler(function(res) {
      if (!res || !res.success) {
        uShowMessage(false, res && res.message ? res.message : 'Gagal memuat data pengguna.');
        return;
      }
      USER_STATE.items = res.data || [];
      uRenderTable();
    })
    .withFailureHandler(function(err) {
      uShowMessage(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .getUsersList(uGetToken());
}

function uRenderTable() {
  const tbody = document.getElementById('uTableBody');
  if (!tbody) return;

  const filtered = USER_STATE.items.filter(function(item) {
    const matchRole = !USER_STATE.filterRole || item.role === USER_STATE.filterRole;
    const q = USER_STATE.search;
    const matchSearch = !q ||
      item.username.toLowerCase().includes(q) ||
      item.nama_lengkap.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q);
    return matchRole && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="padding:18px; text-align:center; color:#64748b;">Tidak ada data pengguna.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(function(u) {
    const badgeColor = u.aktif ? '#dcfce7;color:#166534' : '#fee2e2;color:#991b1b';
    return `
      <tr style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:10px; font-weight:600;">${escapeHtml(u.username)}</td>
        <td style="padding:10px;">${escapeHtml(u.nama_lengkap)}</td>
        <td style="padding:10px;">${escapeHtml(u.email || '-')}</td>
        <td style="padding:10px; text-transform:capitalize;">${escapeHtml(u.role.replace('_', ' '))}</td>
        <td style="padding:10px;">
          <span style="padding:3px 8px; border-radius:99px; font-size:12px; background:${badgeColor};">
            ${u.aktif ? 'Aktif' : 'Nonaktif'}
          </span>
        </td>
        <td style="padding:10px; text-align:right; white-space:nowrap;">
          <button type="button" class="m9-btn-secondary" style="padding:4px 8px; font-size:12px;" data-u-action="edit" data-id="${escapeHtml(u.id)}">
            <i class="bi bi-pencil"></i> Edit
          </button>
          <button type="button" class="m9-btn-secondary" style="padding:4px 8px; font-size:12px; color:#b91c1c;" data-u-action="delete" data-id="${escapeHtml(u.id)}" data-username="${escapeHtml(u.username)}">
            <i class="bi bi-trash"></i> Hapus
          </button>
        </td>
      </tr>
    `;
  }).join('');

  if (!tbody.dataset.uDelegated) {
    tbody.dataset.uDelegated = '1';
    tbody.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-u-action]');
      if (!btn) return;

      const action = btn.dataset.uAction;
      const id = btn.dataset.id || '';
      if (action === 'edit') {
        uEditById(id);
      } else if (action === 'delete') {
        uDeleteById(id, btn.dataset.username || '');
      }
    });
  }
}

function uOpenModal(user) {
  const modal = document.getElementById('uModal');
  const title = document.getElementById('uModalTitle');
  const usernameEl = document.getElementById('uUsername');
  const namaEl = document.getElementById('uNama');
  const emailEl = document.getElementById('uEmail');
  const roleEl = document.getElementById('uRole');
  const passEl = document.getElementById('uPassword');
  const passLabel = document.getElementById('uPassLabel');
  const aktifEl = document.getElementById('uAktif');

  if (user) {
    USER_STATE.editingId = user.id;
    title.textContent = 'Edit Pengguna';
    usernameEl.value = user.username;
    usernameEl.disabled = true;
    namaEl.value = user.nama_lengkap;
    emailEl.value = user.email;
    roleEl.value = user.role;
    passEl.value = '';
    passEl.required = false;
    passLabel.textContent = 'Password Baru (kosongkan jika tidak diubah)';
    aktifEl.checked = !!user.aktif;
  } else {
    USER_STATE.editingId = '';
    title.textContent = 'Tambah Pengguna';
    usernameEl.value = '';
    usernameEl.disabled = false;
    namaEl.value = '';
    emailEl.value = '';
    roleEl.value = 'operator';
    passEl.value = '';
    passEl.required = true;
    passLabel.textContent = 'Password (min. 6 karakter)';
    aktifEl.checked = true;
  }

  modal.style.display = 'flex';
}

function uCloseModal() {
  const modal = document.getElementById('uModal');
  if (modal) modal.style.display = 'none';
}

function uEditById(id) {
  const user = USER_STATE.items.find(function(u) { return u.id === id; });
  if (user) uOpenModal(user);
}

function uHandleSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('uSaveBtn');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  const payload = {
    id: USER_STATE.editingId,
    username: document.getElementById('uUsername').value.trim(),
    nama_lengkap: document.getElementById('uNama').value.trim(),
    email: document.getElementById('uEmail').value.trim(),
    role: document.getElementById('uRole').value,
    password: document.getElementById('uPassword').value,
    aktif: document.getElementById('uAktif').checked
  };

  const runner = google.script.run
    .withSuccessHandler(function(res) {
      btn.disabled = false;
      btn.textContent = 'Simpan';
      if (!res || !res.success) {
        uShowMessage(false, res && res.message ? res.message : 'Gagal menyimpan data.');
        return;
      }
      uCloseModal();
      uShowMessage(true, res.message);
      uLoadUsers();
    })
    .withFailureHandler(function(err) {
      btn.disabled = false;
      btn.textContent = 'Simpan';
      uShowMessage(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    });

  if (USER_STATE.editingId) {
    runner.updateUserRecord(uGetToken(), payload);
  } else {
    runner.createUserRecord(uGetToken(), payload);
  }
}

function uDeleteById(id, username) {
  if (!confirm('Hapus pengguna "' + username + '"? Tindakan ini tidak dapat dibatalkan.')) return;

  google.script.run
    .withSuccessHandler(function(res) {
      if (!res || !res.success) {
        uShowMessage(false, res && res.message ? res.message : 'Gagal menghapus pengguna.');
        return;
      }
      uShowMessage(true, res.message);
      uLoadUsers();
    })
    .withFailureHandler(function(err) {
      uShowMessage(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .deleteUserRecord(uGetToken(), id);
}
/* =========================================
   IDENTITAS SEKOLAH (ADMIN ONLY)
========================================= */

function siGetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function renderSchoolIdentityPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;

  setPageTitle('Identitas Sekolah');

  const role = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase();
  if (role !== 'admin') {
    content.innerHTML = `
      <div class="m9-empty">
        <i class="bi bi-shield-lock"></i>
        <h3>Akses Ditolak</h3>
        <p>Menu Identitas Sekolah hanya dapat diakses oleh Admin.</p>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="m9-page">
      <div class="m9-heading">
        <div>
          <span class="m9-eyebrow">M2 • IDENTITAS</span>
          <h2>Identitas Sekolah</h2>
          <p>Kelola informasi dasar sekolah yang tersimpan pada database dan konfigurasi sistem.</p>
        </div>
        <button type="button" class="m9-refresh" id="siRefreshBtn">
          <i class="bi bi-arrow-clockwise"></i>
          Muat Ulang
        </button>
      </div>

      <div id="siMessage" style="margin-bottom:14px;"></div>

      <div class="m9-info-grid" style="margin-bottom:16px;">
        <div class="m9-info-card">
          <span>School ID</span>
          <strong id="siSchoolId" style="font-size:13px; word-break:break-all;">Memuat...</strong>
        </div>
        <div class="m9-info-card">
          <span>Installation ID</span>
          <strong id="siInstallationId" style="font-size:13px; word-break:break-all;">Memuat...</strong>
        </div>
        <div class="m9-info-card">
          <span>Versi Aplikasi &amp; DB</span>
          <strong id="siVersions" style="font-size:13px;">-</strong>
        </div>
      </div>

      <section class="m9-panel">
        <div class="m9-panel-heading">
          <div>
            <h3><i class="bi bi-building"></i> Form Data Sekolah</h3>
            <p>Perubahan NPSN dan Nama Sekolah akan disinkronkan ke sheet Identitas_Sekolah dan properti sistem.</p>
          </div>
        </div>

        <form id="siForm" style="display:grid; gap:14px; max-width:680px;">
          <div class="m9-schedule-control" style="margin-bottom:0;">
            <label for="siNpsn">NPSN (8 Digit)</label>
            <input
              type="text"
              id="siNpsn"
              class="m9-select"
              maxlength="8"
              inputmode="numeric"
              required
              placeholder="Contoh: 20504413"
            >
            <small>Wajib 8 digit angka sesuai data pokok sekolah.</small>
          </div>

          <div class="m9-schedule-control" style="margin-bottom:0;">
            <label for="siNamaSekolah">Nama Sekolah</label>
            <input
              type="text"
              id="siNamaSekolah"
              class="m9-select"
              maxlength="150"
              required
              placeholder="Nama lengkap sekolah"
            >
            <small>Ditampilkan pada identitas sistem dan laporan.</small>
          </div>

          <div class="m9-schedule-control" style="margin-bottom:0;">
            <label for="siStatus">Status Identitas</label>
            <select id="siStatus" class="m9-select">
              <option value="AKTIF">AKTIF</option>
              <option value="NONAKTIF">NONAKTIF</option>
            </select>
          </div>

          <div class="m9-camera-actions" style="justify-content:flex-end; margin-top:4px;">
            <button type="submit" class="m9-btn-primary" id="siSaveBtn">
              <i class="bi bi-check-lg"></i>
              Simpan Identitas
            </button>
          </div>
        </form>
      </section>
    </div>
  `;

  document.getElementById('siRefreshBtn').addEventListener('click', siLoadIdentity);
  document.getElementById('siForm').addEventListener('submit', siHandleSubmit);

  siLoadIdentity();
}

function siShowMessage(isSuccess, text) {
  const el = document.getElementById('siMessage');
  if (!el) return;
  const bg = isSuccess ? '#dcfce7' : '#fee2e2';
  const fg = isSuccess ? '#166534' : '#991b1b';
  const icon = isSuccess ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill';

  el.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px; padding:10px 14px; border-radius:10px; font-size:13px; background:${bg}; color:${fg};">
      <i class="bi ${icon}"></i>
      <span>${escapeHtml(text)}</span>
    </div>
  `;
}

function siFillForm(data) {
  const d = data || {};
  const npsnEl = document.getElementById('siNpsn');
  const namaEl = document.getElementById('siNamaSekolah');
  const statusEl = document.getElementById('siStatus');
  const schoolIdEl = document.getElementById('siSchoolId');
  const installIdEl = document.getElementById('siInstallationId');
  const versionsEl = document.getElementById('siVersions');

  if (npsnEl) npsnEl.value = d.npsn || '';
  if (namaEl) namaEl.value = d.nama_sekolah || '';
  if (statusEl) statusEl.value = d.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
  if (schoolIdEl) schoolIdEl.textContent = d.school_id || '-';
  if (installIdEl) installIdEl.textContent = d.installation_id || '-';
  if (versionsEl) {
    const appVer = d.versi_aplikasi || '-';
    const dbVer = d.versi_database || '-';
    versionsEl.textContent = 'App ' + appVer + ' • DB ' + dbVer;
  }
}

function siLoadIdentity() {
  const btn = document.getElementById('siRefreshBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Memuat...';
  }

  google.script.run
    .withSuccessHandler(function(res) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }
      if (!res || !res.success) {
        siShowMessage(false, res && res.message ? res.message : 'Gagal memuat identitas sekolah.');
        return;
      }
      siFillForm(res.data);
    })
    .withFailureHandler(function(err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }
      siShowMessage(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .getSchoolIdentity(siGetToken());
}

function siHandleSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('siSaveBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';
  }

  const payload = {
    npsn: document.getElementById('siNpsn').value.trim(),
    nama_sekolah: document.getElementById('siNamaSekolah').value.trim(),
    status: document.getElementById('siStatus').value
  };

  google.script.run
    .withSuccessHandler(function(res) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Identitas';
      }

      if (!res || !res.success) {
        siShowMessage(false, res && res.message ? res.message : 'Gagal menyimpan identitas sekolah.');
        return;
      }

      if (res.data) {
        siFillForm(res.data);
      }
      siShowMessage(true, res.message || 'Identitas sekolah berhasil diperbarui.');
    })
    .withFailureHandler(function(err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Identitas';
      }
      siShowMessage(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .saveSchoolIdentityData(siGetToken(), payload);
}

function m9FormatDisplayTime_(val) {
  if (!val) return '-';
  const str = String(val).trim();

  // Jika formatnya sudah HH:mm atau HH:mm:ss
  const directMatch = str.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (directMatch) {
    return directMatch[1] + ':' + directMatch[2] + (directMatch[3] ? ':' + directMatch[3] : '');
  }

  // Jika string Date seperti "Sat Dec 30 1899 13:02:34 GMT+0707..."
  const embeddedTime = str.match(/\b([01]\d|2[0-3]):([0-5]\d):([0-5]\d)\b/);
  if (embeddedTime) {
    return embeddedTime[1] + ':' + embeddedTime[2] + ':' + embeddedTime[3];
  }

  return str;
}

/* =========================================
   M10 - MANUAL ATTENDANCE FRONTEND
========================================= */

const M10_STATE = {
  date: '',
  time: '',
  schedules: [],
  students: [],
  classes: [],
  records: [],
  filterClass: '',
  filterStatus: '',
  search: ''
};

Object.assign(M10_STATE, {
  selectedStudentId: '',
  selectedStudentLabel: ''
});

function m10GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function m10SyncHolidayWarning_(dateStr) {
  const targetDate = dateStr || M10_STATE.date || '';
  if (!targetDate || typeof syncHolidaySoftWarning !== 'function') return;

  const selectedStudent = (M10_STATE.students || []).find(function(s) {
    return String(s.id) === String(M10_STATE.selectedStudentId || '');
  });
  const kelasId = selectedStudent ? (selectedStudent.kelas_id || '') : '';

  const applyWarning = function() {
    syncHolidaySoftWarning({
      scope: 'm10',
      dateStr: targetDate,
      kelasId: kelasId,
      containerId: 'm10HolidayWarning',
      toastOnce: true
    });
  };

  if (
    typeof HC_STATE !== 'undefined' &&
    !Array.isArray(HC_STATE.items) &&
    !HC_STATE._fetching &&
    typeof getHolidayCalendarList === 'function'
  ) {
    HC_STATE._fetching = true;
    HC_STATE.items = [];
    const token = m10GetToken();
    if (token && typeof google !== 'undefined' && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(res) {
          HC_STATE._fetching = false;
          if (res && res.success && Array.isArray(res.items)) {
            HC_STATE.items = res.items;
          }
          applyWarning();
        })
        .withFailureHandler(function() {
          HC_STATE._fetching = false;
          applyWarning();
        })
        .getHolidayCalendarList(token, { status: 'aktif' });
      return;
    }
    HC_STATE._fetching = false;
  }

  applyWarning();
}

function renderManualAttendancePage() {
  const content = document.getElementById('pageContent');
  if (!content) return;

  if (typeof setPageTitle === 'function') {
    setPageTitle('Absensi Manual');
  }

  const role = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase();
  if (!['admin', 'operator', 'guru'].includes(role)) {
    content.innerHTML = `
      <div class="m10-empty">
        <i class="bi bi-shield-lock"></i>
        <h3>Akses Ditolak</h3>
        <p>Absensi manual hanya dapat diakses oleh Admin, Operator, dan Guru.</p>
      </div>
    `;
    return;
  }

  M10_STATE.selectedStudentId = '';
  M10_STATE.selectedStudentLabel = '';
  if (typeof HOLIDAY_TOAST_CACHE !== 'undefined') {
    HOLIDAY_TOAST_CACHE.m10 = '';
  }

  const holidayBannerHtml = typeof hcRenderBannerHtml === 'function'
    ? hcRenderBannerHtml('m10HolidayBanner')
    : '<div class="hc-banner" id="m10HolidayBanner"><i class="bi bi-calendar-x-fill"></i><div><strong id="m10HolidayBannerTitle">Sedang Libur</strong><span id="m10HolidayBannerDesc"></span></div></div>';

  content.innerHTML = `
    <div class="m10-page">
      <div class="m10-heading">
        <div>
          <span class="m10-eyebrow">M10 • ABSENSI MANUAL</span>
          <h2>Absensi Manual Siswa</h2>
          <p>Catat kehadiran siswa secara manual untuk kasus lupa kartu QR, izin, sakit, atau kondisi khusus.</p>
        </div>
        <button type="button" class="m10-refresh" id="m10RefreshBtn">
          <i class="bi bi-arrow-clockwise"></i>
          Muat Ulang
        </button>
      </div>

      ${holidayBannerHtml}
      <div id="m10HolidayWarning" hidden></div>

      <div class="m10-info-grid">
        <div class="m10-info-card">
          <span>Tanggal</span>
          <strong id="m10Date">-</strong>
        </div>
        <div class="m10-info-card">
          <span>Waktu Server</span>
          <strong id="m10Time">--:--:--</strong>
        </div>
        <div class="m10-info-card">
          <span>Siswa Aktif</span>
          <strong id="m10StudentCount">0</strong>
        </div>
        <div class="m10-info-card">
          <span>Tercatat Hari Ini</span>
          <strong id="m10RecordedCount">0</strong>
        </div>
      </div>

      <section class="m10-panel">
        <div class="m10-panel-heading">
          <div>
            <h3><i class="bi bi-pencil-square"></i> Input Kehadiran Manual</h3>
            <p>Pilih sesi absensi, ketik nama/NIS siswa untuk mencari, lalu tentukan status kehadiran.</p>
          </div>
        </div>

        <div id="m10Alert"></div>

        <form id="m10Form">
          <div class="m10-form-grid">
            <div class="m10-field">
              <label for="m10Schedule">Sesi Absensi</label>
              <select id="m10Schedule" class="m10-control" required disabled>
                <option value="">Memuat sesi...</option>
              </select>
            </div>

            <div class="m10-field m10-field-wide">
              <label for="m10StudentSearch">Cari Nama Siswa</label>
              <div class="m10-combobox" id="m10StudentCombobox">
                <input
                  type="text"
                  id="m10StudentSearch"
                  class="m10-control"
                  autocomplete="off"
                  placeholder="Ketik nama siswa atau NIS untuk mencari..."
                >
                <div id="m10StudentSuggestions" class="m10-suggestions"></div>
              </div>
              <div id="m10SelectedStudent" class="m10-selected-student">
                <span id="m10SelectedStudentText"></span>
                <button type="button" class="m10-clear-student" id="m10ClearStudentBtn">Ganti</button>
              </div>
              <small>Pilih salah satu nama siswa yang muncul dari hasil pencarian otomatis.</small>
            </div>

            <div class="m10-field">
              <label for="m10Status">Status Kehadiran</label>
              <select id="m10Status" class="m10-control" required>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Alpa">Alpa</option>
              </select>
            </div>

            <div class="m10-field m10-field-wide">
              <label for="m10Note">Keterangan (Opsional)</label>
              <input
                type="text"
                id="m10Note"
                class="m10-control"
                maxlength="200"
                placeholder="Contoh: Kartu QR tertinggal, surat izin orang tua, sakit demam..."
              >
            </div>
          </div>

          <div class="m10-form-actions">
            <button type="reset" class="m10-btn-secondary" id="m10ResetBtn">
              <i class="bi bi-x-circle"></i>
              Bersihkan
            </button>
            <button type="submit" class="m10-btn-primary" id="m10SubmitBtn">
              <i class="bi bi-check2-circle"></i>
              Simpan Absensi Manual
            </button>
          </div>
        </form>
      </section>

      <section class="m10-panel">
        <div class="m10-panel-heading">
          <div>
            <h3><i class="bi bi-list-check"></i> Daftar Absensi Hari Ini</h3>
            <p>Menampilkan data kehadiran hari ini termasuk pencatatan manual dan koreksi.</p>
          </div>
        </div>

        <div class="m10-toolbar">
          <div class="m10-search">
            <i class="bi bi-search"></i>
            <input type="text" id="m10Search" placeholder="Cari nama siswa, NIS, kelas, atau sesi...">
          </div>
          <select id="m10FilterStatus" class="m10-filter-select">
            <option value="">Semua Status</option>
            <option value="Hadir">Hadir</option>
            <option value="Terlambat">Terlambat</option>
            <option value="Izin">Izin</option>
            <option value="Sakit">Sakit</option>
            <option value="Alpa">Alpa</option>
          </select>
        </div>

        <div class="m10-table-wrap">
          <table class="m10-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Siswa</th>
                <th>Kelas</th>
                <th>Sesi</th>
                <th>Waktu</th>
                <th>Status</th>
                <th>Metode</th>
                <th>Keterangan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="m10TableBody">
              <tr>
                <td colspan="9" class="m10-empty">Memuat data absensi...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="m10-modal" id="m10CorrectModal">
        <div class="m10-modal-card">
          <div class="m10-modal-header">
            <div>
              <h4>Koreksi Absensi</h4>
              <p>Perubahan status dan keterangan akan dicatat beserta identitas operator.</p>
            </div>
            <button type="button" class="m10-modal-close" id="m10CloseCorrectBtn">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>

          <div class="m10-summary-box" id="m10CorrectMeta"></div>

          <form id="m10CorrectForm">
            <input type="hidden" id="m10CorrectId">

            <div class="m10-field" style="margin-bottom:12px;">
              <label for="m10CorrectStatus">Status Kehadiran Baru</label>
              <select id="m10CorrectStatus" class="m10-control" required>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Alpa">Alpa</option>
              </select>
            </div>

            <div class="m10-field">
              <label for="m10CorrectNote">Keterangan Koreksi</label>
              <input
                type="text"
                id="m10CorrectNote"
                class="m10-control"
                maxlength="200"
                placeholder="Alasan koreksi atau catatan tambahan..."
              >
            </div>

            <div class="m10-form-actions">
              <button type="button" class="m10-btn-secondary" id="m10CancelCorrectBtn">Batal</button>
              <button type="submit" class="m10-btn-primary" id="m10SaveCorrectBtn">
                <i class="bi bi-check-lg"></i>
                Simpan Koreksi
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('m10RefreshBtn').addEventListener('click', m10LoadBootstrap);
  document.getElementById('m10StudentSearch').addEventListener('input', function() {
    M10_STATE.selectedStudentId = '';
    M10_STATE.selectedStudentLabel = '';
    m10UpdateSelectedStudentBadge();
    m10RenderStudentSuggestions(this.value);
    m10SyncHolidayWarning_();
  });
  document.getElementById('m10StudentSearch').addEventListener('focus', function() {
    if (this.value.trim()) {
      m10RenderStudentSuggestions(this.value);
    }
  });
  document.getElementById('m10ClearStudentBtn').addEventListener('click', function() {
    m10ClearSelectedStudent(true);
    m10SyncHolidayWarning_();
  });
  if (!document.documentElement.dataset.m10OutsideClickBound) {
    document.documentElement.dataset.m10OutsideClickBound = '1';
    document.addEventListener('click', function(ev) {
      const box = document.getElementById('m10StudentCombobox');
      const sug = document.getElementById('m10StudentSuggestions');
      if (box && sug && !box.contains(ev.target)) {
        sug.classList.remove('show');
      }
    });
  }
  document.getElementById('m10Form').addEventListener('submit', m10HandleSubmit);
  document.getElementById('m10ResetBtn').addEventListener('click', function() {
    setTimeout(function() {
      m10ClearSelectedStudent(false);
      m10SyncHolidayWarning_();
    }, 0);
  });
  document.getElementById('m10Search').addEventListener('input', function() {
    M10_STATE.search = this.value.trim().toLowerCase();
    m10RenderTable();
  });
  document.getElementById('m10FilterStatus').addEventListener('change', function() {
    M10_STATE.filterStatus = this.value;
    m10RenderTable();
  });

  const correctModal = document.getElementById('m10CorrectModal');
  document.getElementById('m10CloseCorrectBtn').addEventListener('click', m10CloseCorrectModal);
  document.getElementById('m10CancelCorrectBtn').addEventListener('click', m10CloseCorrectModal);
  document.getElementById('m10CorrectForm').addEventListener('submit', m10HandleCorrectSubmit);
  if (correctModal) {
    correctModal.addEventListener('click', function(ev) {
      if (ev.target === correctModal) m10CloseCorrectModal();
    });
  }

  m10LoadBootstrap();
}

function m10OpenCorrectModal(recordId, fallbackRecord) {
  let rec = (typeof M10_STATE !== 'undefined' && Array.isArray(M10_STATE.records))
    ? M10_STATE.records.find(function(r) { return String(r.id) === String(recordId); })
    : null;

  if (!rec && fallbackRecord) {
    rec = fallbackRecord;
  }

  if (!rec) {
    m10ShowAlert(false, 'Data absensi tidak ditemukan untuk dikoreksi.');
    return;
  }

  const modal = ensureCorrectModal_();
  if (!modal) return;

  document.getElementById('m10CorrectId').value = rec.id || '';
  document.getElementById('m10CorrectStatus').value = rec.status || 'Hadir';
  document.getElementById('m10CorrectNote').value = rec.keterangan || '';

  document.getElementById('m10CorrectMeta').innerHTML = `
    <div><strong>Siswa:</strong> ${escapeHtml(rec.nama || '-')} (${escapeHtml(rec.kelas || '-')})</div>
    <div><strong>Sesi &amp; Waktu:</strong> ${escapeHtml(rec.sesi || '-')} • ${escapeHtml(rec.jam || '-')}</div>
    <div><strong>Status Saat Ini:</strong> ${escapeHtml(rec.status || '-')}</div>
  `;

  modal.classList.add('show');
}

function m10CloseCorrectModal() {
  const modal = document.getElementById('m10CorrectModal');
  if (modal) modal.classList.remove('show');
}

function m10HandleCorrectSubmit(e) {
  e.preventDefault();

  const btn = document.getElementById('m10SaveCorrectBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';
  }

  const payload = {
    id: document.getElementById('m10CorrectId').value,
    status: document.getElementById('m10CorrectStatus').value,
    keterangan: document.getElementById('m10CorrectNote').value.trim()
  };

  google.script.run
    .withSuccessHandler(function(res) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Koreksi';
      }

      if (!res || !res.success) {
        m10ShowAlert(false, res && res.message ? res.message : 'Gagal menyimpan koreksi absensi.');
        return;
      }

      m10CloseCorrectModal();
      m10ShowAlert(true, res.message || 'Koreksi absensi berhasil disimpan.');

      if (res.record) {
        const idx = M10_STATE.records.findIndex(function(r) {
          return String(r.id) === String(res.record.id);
        });
        if (idx >= 0) {
          M10_STATE.records[idx] = Object.assign({}, M10_STATE.records[idx], res.record);
        }
        if (typeof m10RenderTable === 'function') {
          m10RenderTable();
        }

        // LETAKKAN DI SINI: sinkronkan perubahan ke tabel M13 (Absensi Terakhir)
        if (typeof M13_STATE !== 'undefined' && Array.isArray(M13_STATE.logs)) {
          const m13Idx = M13_STATE.logs.findIndex(function(r) {
            return String(r.id) === String(res.record.id);
          });
          if (m13Idx >= 0) {
            M13_STATE.logs[m13Idx] = Object.assign({}, M13_STATE.logs[m13Idx], res.record);
            if (document.getElementById('m13TableBody') && typeof m13RenderTable === 'function') {
              m13RenderTable();
            }
          }
        }
      } else if (typeof m10LoadBootstrap === 'function') {
        m10LoadBootstrap();
      }
    })
    .withFailureHandler(function(err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-lg"></i> Simpan Koreksi';
      }
      m10ShowAlert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .correctManualAttendance(m10GetToken(), payload);
}

function m10RenderTable() {
  const tbody = document.getElementById('m10TableBody');
  if (!tbody) return;

  const q = M10_STATE.search;
  const stFilter = M10_STATE.filterStatus;

  const filtered = M10_STATE.records.filter(function(r) {
    const matchStatus = !stFilter || String(r.status) === stFilter;
    const matchSearch = !q ||
      String(r.nama || '').toLowerCase().includes(q) ||
      String(r.nis || '').toLowerCase().includes(q) ||
      String(r.kelas || '').toLowerCase().includes(q) ||
      String(r.sesi || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" class="m10-empty">
          <i class="bi bi-inbox"></i>
          <div>Belum ada data absensi yang cocok dengan filter hari ini.</div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(function(r, idx) {
    const statusRaw = String(r.status || 'Hadir');
    const statusSlug = statusRaw.toLowerCase();
    const validSlug = ['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].includes(statusSlug)
      ? statusSlug
      : 'hadir';

    const actionHtml = r.id
      ? `<button type="button" class="m10-action-btn" onclick="m10OpenCorrectModal('${escapeHtml(r.id)}')">
           <i class="bi bi-pencil-square"></i> Koreksi
         </button>`
      : '-';

    return `
      <tr>
        <td><strong>${idx + 1}</strong></td>
        <td>
          <span class="m10-student-name">${escapeHtml(r.nama || 'Siswa')}</span>
          ${r.nis ? `<span class="m10-student-sub">NIS: ${escapeHtml(r.nis)}</span>` : ''}
        </td>
        <td>${escapeHtml(r.kelas || '-')}</td>
        <td>${escapeHtml(r.sesi || '-')}</td>
        <td><strong>${escapeHtml(r.jam || '-')}</strong></td>
        <td><span class="m10-status ${validSlug}">${escapeHtml(statusRaw)}</span></td>
        <td><span class="m10-method-badge">${escapeHtml(r.metode || 'qr')}</span></td>
        <td>${escapeHtml(r.keterangan || '-')}</td>
        <td>${actionHtml}</td>
      </tr>
    `;
  }).join('');
}

function m10UpdateSelectedStudentBadge() {
  const badge = document.getElementById('m10SelectedStudent');
  const textEl = document.getElementById('m10SelectedStudentText');
  if (!badge || !textEl) return;

  if (M10_STATE.selectedStudentId && M10_STATE.selectedStudentLabel) {
    textEl.textContent = 'Terpilih: ' + M10_STATE.selectedStudentLabel;
    badge.classList.add('show');
  } else {
    textEl.textContent = '';
    badge.classList.remove('show');
  }
}

function m10ClearSelectedStudent(focusInput) {
  M10_STATE.selectedStudentId = '';
  M10_STATE.selectedStudentLabel = '';
  const input = document.getElementById('m10StudentSearch');
  const sug = document.getElementById('m10StudentSuggestions');
  if (input) {
    input.value = '';
    if (focusInput) input.focus();
  }
  if (sug) {
    sug.innerHTML = '';
    sug.classList.remove('show');
  }
  m10UpdateSelectedStudentBadge();
}

function m10RenderStudentSuggestions(query) {
  const sug = document.getElementById('m10StudentSuggestions');
  if (!sug) return;

  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    sug.innerHTML = '';
    sug.classList.remove('show');
    return;
  }

  const matches = M10_STATE.students.filter(function(st) {
    const nama = String(st.nama || '').toLowerCase();
    const nis = String(st.nis || '').toLowerCase();
    const kelas = String(st.kelas || '').toLowerCase();
    return nama.includes(q) || nis.includes(q) || kelas.includes(q);
  }).slice(0, 20);

  if (!matches.length) {
    sug.innerHTML = `<div style="padding:10px 12px; font-size:12px; color:#64748b;">Tidak ada siswa yang cocok dengan "${escapeHtml(query)}".</div>`;
    sug.classList.add('show');
    return;
  }

  sug.innerHTML = matches.map(function(st) {
    const label = st.nama + (st.kelas ? ' • ' + st.kelas : '');
    const sub = [
      st.nis ? 'NIS: ' + st.nis : '',
      st.kelas ? 'Kelas: ' + st.kelas : ''
    ].filter(Boolean).join(' | ');

    return `
      <button
        type="button"
        class="m10-suggestion-item"
        data-id="${escapeHtml(st.id)}"
        data-label="${escapeHtml(label)}"
      >
        <strong>${escapeHtml(st.nama)}</strong>
        <small>${escapeHtml(sub || '-')}</small>
      </button>
    `;
  }).join('');

  sug.querySelectorAll('.m10-suggestion-item').forEach(function(btn) {
    btn.addEventListener('click', function() {
      const id = this.getAttribute('data-id') || '';
      const label = this.getAttribute('data-label') || '';
      M10_STATE.selectedStudentId = id;
      M10_STATE.selectedStudentLabel = label;

      const input = document.getElementById('m10StudentSearch');
      if (input) input.value = label;

      sug.classList.remove('show');
      m10UpdateSelectedStudentBadge();
    });
  });

  sug.classList.add('show');
}

function m10ShowAlert(isSuccess, text) {
  const el = document.getElementById('m10Alert');
  if (!el) return;
  const cls = isSuccess ? 'success' : 'error';
  const icon = isSuccess ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill';
  el.innerHTML = `
    <div class="m10-alert ${cls}">
      <i class="bi ${icon}"></i>
      <span>${escapeHtml(text)}</span>
    </div>
  `;
}

function m10LoadBootstrap() {
  const btn = document.getElementById('m10RefreshBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Memuat...';
  }

  google.script.run
    .withSuccessHandler(function(res) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }

      if (!res || !res.success) {
        m10ShowAlert(false, res && res.message ? res.message : 'Gagal memuat data absensi manual.');
        return;
      }

      M10_STATE.date = res.date || '';
      M10_STATE.time = res.time || '';
      M10_STATE.schedules = res.schedules || [];
      M10_STATE.students = res.students || [];
      M10_STATE.classes = res.classes || [];
      M10_STATE.records = res.records || [];

      const dateEl = document.getElementById('m10Date');
      const timeEl = document.getElementById('m10Time');
      const stCountEl = document.getElementById('m10StudentCount');
      const recCountEl = document.getElementById('m10RecordedCount');

      if (dateEl) dateEl.textContent = M10_STATE.date || '-';
      if (timeEl) timeEl.textContent = M10_STATE.time || '--:--:--';
      if (stCountEl) stCountEl.textContent = String(M10_STATE.students.length);
      if (recCountEl) recCountEl.textContent = String(M10_STATE.records.length);

      if (typeof hcCheckHolidayForPage === 'function') {
        const selectedStudent = (M10_STATE.students || []).find(function(s) {
          return String(s.id) === String(M10_STATE.selectedStudentId || '');
        });
        const classId = selectedStudent ? (selectedStudent.kelas_id || '') : '';
        hcCheckHolidayForPage('m10HolidayBanner', M10_STATE.date || '', classId);
      }

      m10PopulateSchedules();
      m10RenderTable();
    })
    .withFailureHandler(function(err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-arrow-clockwise"></i> Muat Ulang';
      }
      m10ShowAlert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .getManualAttendanceBootstrap(m10GetToken());
}

function m10PopulateSchedules() {
  const select = document.getElementById('m10Schedule');
  if (!select) return;

  if (!M10_STATE.schedules.length) {
    select.innerHTML = '<option value="">Tidak ada jadwal aktif hari ini</option>';
    select.disabled = true;
    return;
  }

  select.disabled = false;
  select.innerHTML =
    '<option value="">-- Pilih Sesi Absensi --</option>' +
    M10_STATE.schedules.map(function(sc) {
      const label = (sc.nama_pengaturan || sc.jenis_nama || 'Sesi') +
        ' (' + (sc.jam_mulai || '') + ' - ' + (sc.jam_selesai || '') + ')';
      return `<option value="${escapeHtml(sc.id)}">${escapeHtml(label)}</option>`;
    }).join('');
}

function m10HandleSubmit(e) {
  e.preventDefault();

  if (!M10_STATE.selectedStudentId) {
    m10ShowAlert(false, 'Ketik dan pilih nama siswa dari daftar pencarian terlebih dahulu.');
    const input = document.getElementById('m10StudentSearch');
    if (input) input.focus();
    return;
  }

  const btn = document.getElementById('m10SubmitBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';
  }

  const payload = {
    pengaturan_absensi_id: document.getElementById('m10Schedule').value,
    siswa_id: M10_STATE.selectedStudentId,
    status: document.getElementById('m10Status').value,
    keterangan: document.getElementById('m10Note').value.trim()
  };

  google.script.run
    .withSuccessHandler(function(res) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check2-circle"></i> Simpan Absensi Manual';
      }

      if (!res || !res.success) {
        m10ShowAlert(false, res && res.message ? res.message : 'Gagal menyimpan absensi manual.');
        return;
      }

      m10ShowAlert(true, res.message || 'Absensi manual berhasil disimpan.');
      m10ClearSelectedStudent(false);
      document.getElementById('m10Note').value = '';

      if (res.record) {
        M10_STATE.records.unshift(res.record);
        const recCountEl = document.getElementById('m10RecordedCount');
        if (recCountEl) recCountEl.textContent = String(M10_STATE.records.length);
        m10RenderTable();
      }
    })
    .withFailureHandler(function(err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check2-circle"></i> Simpan Absensi Manual';
      }
      m10ShowAlert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .recordManualAttendance(m10GetToken(), payload);
}

/* =========================================
   M11 - MONITORING SISWA (BK)
========================================= */

const M11_STATE = {
  days: 30,
  classId: '',
  risk: '',
  search: '',
  classes: [],
  schedules: [],
  students: [],
  summary: {},
  selectedStudentId: ''
};

function m11GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function renderMonitoringPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;
  setPageTitle('Monitoring Siswa');

  const role = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase();
  if (!['bk', 'admin'].includes(role)) {
    content.innerHTML = `<div class="m9-empty"><i class="bi bi-shield-lock"></i><h3>Akses Ditolak</h3><p>Menu Monitoring Siswa khusus BK dan Admin.</p></div>`;
    return;
  }

  content.innerHTML = `
    <div class="m11-page">
      <div class="m11-heading">
        <div>
          <span class="m9-eyebrow">M11 • MONITORING BK</span>
          <h2>Monitoring Siswa</h2>
          <p>Deteksi dini kehadiran, input status tidak hadir (Sakit, Izin, Alpa), dan tindak lanjut konseling.</p>
        </div>
        <button type="button" class="m11-btn m11-btn-light" id="m11RefreshBtn">
          <i class="bi bi-arrow-clockwise"></i> Muat Ulang
        </button>
      </div>

      <div class="m11-summary">
        <div class="m11-card"><span>Perlu Perhatian</span><strong id="m11NeedAttention">0</strong></div>
        <div class="m11-card"><span>Total Alpa</span><strong id="m11TotalAlpa">0</strong></div>
        <div class="m11-card"><span>Total Terlambat</span><strong id="m11TotalLate">0</strong></div>
        <div class="m11-card"><span>Sudah Ditindaklanjuti</span><strong id="m11Handled">0</strong></div>
      </div>

      <section class="m11-panel">
        <h3 style="margin:0 0 4px;font-size:15px;">Input Status Tidak Hadir (Sakit / Izin / Alpa)</h3>
        <p style="margin:0 0 12px;font-size:12px;color:#64748b;">Dicatat ke sheet Absensi (metode bk_monitoring) dan LOG_AKTIVITAS.</p>
        <div id="m11Alert"></div>
        <form id="m11AbsenceForm">
          <div class="m11-form-grid">
            <div class="m11-field">
              <label for="m11AbsenceDate">Tanggal</label>
              <input type="date" id="m11AbsenceDate" class="m11-input" required>
            </div>
            <div class="m11-field">
              <label for="m11AbsenceSchedule">Sesi Absensi</label>
              <select id="m11AbsenceSchedule" class="m11-select" required></select>
            </div>
            <div class="m11-field">
              <label for="m11AbsenceStudent">Siswa</label>
              <select id="m11AbsenceStudent" class="m11-select" required></select>
            </div>
            <div class="m11-field">
              <label for="m11AbsenceStatus">Status</label>
              <select id="m11AbsenceStatus" class="m11-select" required>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Izin</option>
                <option value="Alpa">Alpa</option>
              </select>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
            <input type="text" id="m11AbsenceNote" class="m11-input" style="flex:1;min-width:220px;" placeholder="Keterangan (surat dokter, izin wali murid, dll.)">
            <button type="submit" class="m11-btn m11-btn-primary" id="m11AbsenceSubmit">
              <i class="bi bi-check2-circle"></i> Simpan Status
            </button>
          </div>
        </form>
      </section>

      <section class="m11-panel">
        <div class="m11-toolbar">
          <input type="search" id="m11Search" class="m11-input m11-search" placeholder="Cari nama atau NIS siswa...">
          <select id="m11ClassFilter" class="m11-select"><option value="">Semua Kelas</option></select>
          <select id="m11RiskFilter" class="m11-select">
            <option value="">Semua Risiko</option>
            <option value="kritis">Kritis</option>
            <option value="waspada">Waspada</option>
            <option value="normal">Normal</option>
          </select>
          <select id="m11DaysFilter" class="m11-select">
            <option value="7">7 Hari</option>
            <option value="30" selected>30 Hari</option>
            <option value="90">90 Hari</option>
          </select>
        </div>

        <div class="m11-table-wrap">
          <table class="m11-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th>Kelas</th>
                <th>H / T / I / S / A</th>
                <th>Streak Alpa</th>
                <th>Risiko</th>
                <th>Tindak Lanjut</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="m11TableBody">
              <tr><td colspan="7" style="text-align:center;padding:18px;">Memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="m11-modal" id="m11Modal">
        <div class="m11-modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h4 id="m11ModalTitle" style="margin:0;">Detail &amp; Tindak Lanjut BK</h4>
            <button type="button" class="m11-btn m11-btn-light" id="m11CloseModal">&times;</button>
          </div>
          <div id="m11ModalLogs" style="max-height:200px;overflow-y:auto;margin-bottom:14px;"></div>
          <form id="m11FollowupForm" style="display:grid;gap:10px;">
            <select id="m11FollowupStatus" class="m11-select" required>
              <option value="Belum Ditangani">Belum Ditangani</option>
              <option value="Dipanggil Wali Murid">Dipanggil Wali Murid</option>
              <option value="Home Visit">Home Visit</option>
              <option value="Dalam Pembinaan">Dalam Pembinaan</option>
              <option value="Selesai">Selesai</option>
            </select>
            <input type="text" id="m11FollowupType" class="m11-input" placeholder="Jenis penanganan (mis. Panggilan Orang Tua, Konseling)" required>
            <textarea id="m11FollowupNote" class="m11-input" rows="3" placeholder="Ringkasan hasil tindak lanjut BK..." required></textarea>
            <button type="submit" class="m11-btn m11-btn-primary">Simpan Catatan BK</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('m11RefreshBtn').addEventListener('click', m11Load);
  document.getElementById('m11AbsenceForm').addEventListener('submit', m11SubmitAbsence);
  document.getElementById('m11Search').addEventListener('input', function() { M11_STATE.search = this.value.trim().toLowerCase(); m11RenderTable(); });
  document.getElementById('m11ClassFilter').addEventListener('change', function() { M11_STATE.classId = this.value; m11RenderTable(); });
  document.getElementById('m11RiskFilter').addEventListener('change', function() { M11_STATE.risk = this.value; m11RenderTable(); });
  document.getElementById('m11DaysFilter').addEventListener('change', function() { M11_STATE.days = Number(this.value || 30); m11Load(); });
  document.getElementById('m11CloseModal').addEventListener('click', function() { document.getElementById('m11Modal').classList.remove('show'); });
  document.getElementById('m11FollowupForm').addEventListener('submit', m11SubmitFollowup);

  m11Load();
}

function m11Alert(ok, msg) {
  const el = document.getElementById('m11Alert');
  if (!el) return;
  el.innerHTML = `<div class="m10-alert ${ok ? 'success' : 'error'}">${escapeHtml(msg)}</div>`;
}

function m11Load() {
  google.script.run
    .withSuccessHandler(function(res) {
      if (!res || !res.success) {
        m11Alert(false, res && res.message ? res.message : 'Gagal memuat data monitoring.');
        return;
      }
      M11_STATE.classes = res.classes || [];
      M11_STATE.schedules = res.schedules || [];
      M11_STATE.students = res.students || [];
      M11_STATE.summary = res.summary || {};

      const dateInput = document.getElementById('m11AbsenceDate');
      if (dateInput && !dateInput.value) dateInput.value = res.today || '';

      document.getElementById('m11NeedAttention').textContent = String(M11_STATE.summary.needAttention || 0);
      document.getElementById('m11TotalAlpa').textContent = String(M11_STATE.summary.totalAlpa || 0);
      document.getElementById('m11TotalLate').textContent = String(M11_STATE.summary.totalTerlambat || 0);
      document.getElementById('m11Handled').textContent = String(M11_STATE.summary.handledCount || 0);

      document.getElementById('m11ClassFilter').innerHTML =
        '<option value="">Semua Kelas</option>' +
        M11_STATE.classes.map(function(c) { return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nama_kelas)}</option>`; }).join('');

      document.getElementById('m11AbsenceSchedule').innerHTML =
        '<option value="">-- Pilih Sesi --</option>' +
        M11_STATE.schedules.map(function(sc) { return `<option value="${escapeHtml(sc.id)}">${escapeHtml(sc.nama_pengaturan)}</option>`; }).join('');

      document.getElementById('m11AbsenceStudent').innerHTML =
        '<option value="">-- Pilih Siswa --</option>' +
        M11_STATE.students.map(function(s) { return `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nama + ' (' + s.kelas + ')')}</option>`; }).join('');

      m11RenderTable();
    })
    .withFailureHandler(function(err) {
      m11Alert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .getStudentMonitoringData(m11GetToken(), { days: M11_STATE.days });
}

function m11SubmitAbsence(e) {
  e.preventDefault();
  const btn = document.getElementById('m11AbsenceSubmit');
  btn.disabled = true;

  const payload = {
    tanggal: document.getElementById('m11AbsenceDate').value,
    pengaturan_absensi_id: document.getElementById('m11AbsenceSchedule').value,
    siswa_id: document.getElementById('m11AbsenceStudent').value,
    status: document.getElementById('m11AbsenceStatus').value,
    keterangan: document.getElementById('m11AbsenceNote').value.trim()
  };

  google.script.run
    .withSuccessHandler(function(res) {
      btn.disabled = false;
      m11Alert(!!(res && res.success), (res && res.message) || 'Selesai.');
      if (res && res.success) {
        document.getElementById('m11AbsenceNote').value = '';
        m11Load();
      }
    })
    .withFailureHandler(function(err) {
      btn.disabled = false;
      m11Alert(false, err && err.message ? err.message : 'Kesalahan server.');
    })
    .recordStudentAbsenceStatus(m11GetToken(), payload);
}

function m11RenderTable() {
  const tbody = document.getElementById('m11TableBody');
  if (!tbody) return;

  const rows = M11_STATE.students.filter(function(s) {
    if (M11_STATE.classId && String(s.kelas_id) !== String(M11_STATE.classId)) return false;
    if (M11_STATE.risk && s.riskLevel !== M11_STATE.risk) return false;
    if (M11_STATE.search) {
      const hay = (s.nama + ' ' + s.nis + ' ' + s.kelas).toLowerCase();
      if (!hay.includes(M11_STATE.search)) return false;
    }
    return true;
  });

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:18px;">Tidak ada siswa yang cocok.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map(function(s) {
    return `
      <tr>
        <td><strong>${escapeHtml(s.nama)}</strong><div style="font-size:11px;color:#64748b;">NIS: ${escapeHtml(s.nis || '-')}</div></td>
        <td>${escapeHtml(s.kelas)}</td>
        <td>${s.hadir} / ${s.terlambat} / ${s.izin} / ${s.sakit} / <strong>${s.alpa}</strong></td>
        <td>${s.streakAlpa} hari</td>
        <td><span class="m11-badge ${escapeHtml(s.riskLevel)}">${escapeHtml(s.riskLevel.toUpperCase())}</span></td>
        <td>${escapeHtml(s.followupStatus || 'Belum Ditangani')}</td>
        <td><button type="button" class="m11-btn m11-btn-light" data-m11-action="detail" data-id="${escapeHtml(s.id)}">Detail &amp; Catatan</button></td>
      </tr>
    `;
  }).join('');

  if (!tbody.dataset.m11Delegated) {
    tbody.dataset.m11Delegated = '1';
    tbody.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-m11-action="detail"]');
      if (!btn) return;
      m11OpenDetail(btn.dataset.id || '');
    });
  }
}

function m11OpenDetail(studentId) {
  const st = M11_STATE.students.find(function(s) { return String(s.id) === String(studentId); });
  if (!st) return;

  M11_STATE.selectedStudentId = st.id;
  document.getElementById('m11ModalTitle').textContent = st.nama + ' (' + st.kelas + ')';
  document.getElementById('m11FollowupStatus').value = st.followupStatus || 'Belum Ditangani';

  const logsHtml = (st.logs || []).map(function(l) {
    return `<div class="m11-log-item"><strong>${escapeHtml(l.tanggal)}</strong> • ${escapeHtml(l.jam)} • <strong>${escapeHtml(l.status)}</strong> (${escapeHtml(l.metode)})<br><span style="color:#64748b;">${escapeHtml(l.sesi)} ${l.keterangan ? '— ' + escapeHtml(l.keterangan) : ''}</span></div>`;
  }).join('');

  document.getElementById('m11ModalLogs').innerHTML = logsHtml || '<div style="font-size:12px;color:#64748b;">Belum ada riwayat pada rentang ini.</div>';
  document.getElementById('m11Modal').classList.add('show');
}

function m11SubmitFollowup(e) {
  e.preventDefault();
  const payload = {
    siswa_id: M11_STATE.selectedStudentId,
    status_tindak_lanjut: document.getElementById('m11FollowupStatus').value,
    jenis_penanganan: document.getElementById('m11FollowupType').value.trim(),
    ringkasan: document.getElementById('m11FollowupNote').value.trim()
  };

  google.script.run
    .withSuccessHandler(function(res) {
      m11Alert(!!(res && res.success), (res && res.message) || 'Selesai.');
      if (res && res.success) {
        document.getElementById('m11Modal').classList.remove('show');
        document.getElementById('m11FollowupType').value = '';
        document.getElementById('m11FollowupNote').value = '';
        m11Load();
      }
    })
    .withFailureHandler(function(err) {
      m11Alert(false, err && err.message ? err.message : 'Kesalahan server.');
    })
    .saveStudentFollowupNote(m11GetToken(), payload);
}

/* =========================================
   M12 - LAPORAN ABSENSI
========================================= */

const M12_STATE = {
  mode: 'kelas',
  data: null,
  loading: false
};

function m12GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function m12GetColumnCount(mode) {
  if (mode === 'log') return 8;
  return 9;
}

function m12RenderSkeleton(mode) {
  const activeMode = mode || M12_STATE.mode || 'kelas';
  const cols = m12GetColumnCount(activeMode);

  document.querySelectorAll('.m12-summary .m12-card').forEach(function(card) {
    card.classList.add('is-loading');
  });

  const thead = document.getElementById('m12Thead');
  const tbody = document.getElementById('m12Tbody');
  if (!thead || !tbody) return;

  if (!thead.innerHTML.trim()) {
    thead.innerHTML = activeMode === 'log'
      ? '<tr><th>Tanggal</th><th>Jam</th><th>Siswa</th><th>Kelas</th><th>Sesi</th><th>Status</th><th>Metode</th><th>Keterangan</th></tr>'
      : '<tr><th>Identitas</th><th>Info</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Total</th><th>% Kehadiran</th></tr>';
  }

  const widths = ['mid', 'short', 'short', 'short', 'short', 'short', 'short', 'short', 'mid'];
  const rowsHtml = Array.from({ length: 6 }, function() {
    const cells = Array.from({ length: cols }, function(_, cIdx) {
      const w = widths[cIdx % widths.length];
      return `<td><div class="m12-skel m12-skel-line ${w}"></div></td>`;
    }).join('');
    return `<tr>${cells}</tr>`;
  }).join('');

  tbody.innerHTML = rowsHtml;
}

function m12ClearSkeleton() {
  document.querySelectorAll('.m12-summary .m12-card').forEach(function(card) {
    card.classList.remove('is-loading');
  });
}

function m12SetLoading(isLoading) {
  M12_STATE.loading = Boolean(isLoading);

  const ids = ['m12RefreshBtn', 'm12ApplyBtn', 'm12PrintBtn', 'm12Period', 'm12Class', 'm12Student', 'm12Status', 'm12Year', 'm12Semester', 'm12IncludeLate'];
  ids.forEach(function(id) {
    const el = document.getElementById(id);
    if (el) el.disabled = M12_STATE.loading;
  });

  document.querySelectorAll('.m12-tab').forEach(function(btn) {
    btn.disabled = M12_STATE.loading;
  });

  if (M12_STATE.loading) {
    m12RenderSkeleton(M12_STATE.mode);
  } else {
    m12ClearSkeleton();
  }
}

function renderAttendanceReportPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;
  setPageTitle('Laporan Absensi');

  content.innerHTML = `
    <div class="m12-page">
      <div class="m12-print-header" id="m12PrintHeader">
        <h3 style="margin:0 0 4px;">LAPORAN REKAPITULASI ABSENSI SISWA</h3>
        <div id="m12PrintMeta" style="font-size:11px;color:#334155;"></div>
      </div>

      <div class="m12-heading m12-no-print">
        <div>
          <span class="m9-eyebrow">M12 • LAPORAN ABSENSI</span>
          <h2>Laporan Absensi</h2>
          <p>Rekap harian, mingguan, bulanan, semester, tahun pelajaran, per kelas, per siswa, dan cetak A4.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="m12-btn m12-btn-light" id="m12RefreshBtn">
            <i class="bi bi-arrow-clockwise"></i> Muat Ulang
          </button>
          <button type="button" class="m12-btn m12-btn-primary" id="m12PrintBtn">
            <i class="bi bi-printer"></i> Cetak A4
          </button>
        </div>
      </div>

      <section class="m12-panel m12-no-print">
        <div class="m12-filters">
          <div class="m12-field">
            <label for="m12Period">Periode Laporan</label>
            <select id="m12Period" class="m12-select">
              <option value="harian">Harian</option>
              <option value="mingguan">Mingguan</option>
              <option value="bulanan" selected>Bulanan</option>
              <option value="semester">Per Semester</option>
              <option value="tahun">Per Tahun Pelajaran</option>
              <option value="custom">Rentang Tanggal Custom</option>
            </select>
          </div>
          <div class="m12-field">
            <label for="m12StartDate">Dari Tanggal</label>
            <input type="date" id="m12StartDate" class="m12-input">
          </div>
          <div class="m12-field">
            <label for="m12EndDate">Sampai Tanggal</label>
            <input type="date" id="m12EndDate" class="m12-input">
          </div>
          <div class="m12-field">
            <label for="m12Class">Kelas</label>
            <select id="m12Class" class="m12-select"><option value="">Semua Kelas</option></select>
          </div>
          <div class="m12-field">
            <label for="m12Student">Siswa</label>
            <select id="m12Student" class="m12-select"><option value="">Semua Siswa</option></select>
          </div>
          <div class="m12-field">
            <label for="m12Status">Status</label>
            <select id="m12Status" class="m12-select">
              <option value="">Semua Status</option>
              <option value="Hadir">Hadir</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Alpa">Alpa</option>
            </select>
          </div>
          <div class="m12-field">
            <label for="m12Year">Tahun Pelajaran</label>
            <select id="m12Year" class="m12-select"><option value="">Aktif</option></select>
          </div>
          <div class="m12-field">
            <label for="m12Semester">Semester</label>
            <select id="m12Semester" class="m12-select"><option value="">Aktif</option></select>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;flex-wrap:wrap;">
          <label style="font-size:12px;display:inline-flex;align-items:center;gap:6px;">
            <input type="checkbox" id="m12IncludeLate" checked>
            Hitung Terlambat dalam Persentase Kehadiran
          </label>
          <button type="button" class="m12-btn m12-btn-primary" id="m12ApplyBtn">
            <i class="bi bi-funnel"></i> Terapkan Filter
          </button>
        </div>
        <div id="m12Alert" style="margin-top:10px;"></div>
      </section>

      <div class="m12-summary">
        <div class="m12-card is-loading"><span>Hadir</span><strong id="m12SumHadir">0</strong><div class="m12-skel m12-skel-val"></div></div>
        <div class="m12-card is-loading"><span>Terlambat</span><strong id="m12SumLate">0</strong><div class="m12-skel m12-skel-val"></div></div>
        <div class="m12-card is-loading"><span>Izin</span><strong id="m12SumIzin">0</strong><div class="m12-skel m12-skel-val"></div></div>
        <div class="m12-card is-loading"><span>Sakit</span><strong id="m12SumSakit">0</strong><div class="m12-skel m12-skel-val"></div></div>
        <div class="m12-card is-loading"><span>Alpa</span><strong id="m12SumAlpa">0</strong><div class="m12-skel m12-skel-val"></div></div>
        <div class="m12-card is-loading"><span>% Kehadiran</span><strong id="m12SumRate">0%</strong><div class="m12-skel m12-skel-val"></div></div>
      </div>

      <section class="m12-panel">
        <div class="m12-tabs">
          <button type="button" class="m12-tab active" data-mode="kelas">Per Kelas</button>
          <button type="button" class="m12-tab" data-mode="siswa">Per Siswa</button>
          <button type="button" class="m12-tab" data-mode="log">Rincian Log</button>
        </div>

        <div class="m12-table-wrap">
          <table class="m12-table">
            <thead id="m12Thead"></thead>
            <tbody id="m12Tbody"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  document.getElementById('m12RefreshBtn').addEventListener('click', function() { m12Load(false); });
  document.getElementById('m12ApplyBtn').addEventListener('click', function() { m12Load(true); });
  document.getElementById('m12PrintBtn').addEventListener('click', function() { window.print(); });
  document.getElementById('m12Period').addEventListener('change', function() {
    if (this.value !== 'custom') {
      document.getElementById('m12StartDate').value = '';
      document.getElementById('m12EndDate').value = '';
      m12Load(true);
    }
  });

  document.querySelectorAll('.m12-tab').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (M12_STATE.loading) return;
      document.querySelectorAll('.m12-tab').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active');
      M12_STATE.mode = btn.dataset.mode;
      m12RenderReport();
    });
  });

  m12RenderSkeleton(M12_STATE.mode);
  m12Load(false);
}

function m12Alert(ok, msg) {
  const el = document.getElementById('m12Alert');
  if (!el) return;
  el.innerHTML = `<div class="m10-alert ${ok ? 'success' : 'error'}">${escapeHtml(msg)}</div>`;
}

function m12Load(useCustomDates) {
  if (M12_STATE.loading) return;

  m12Alert(true, '');
  document.getElementById('m12Alert').innerHTML = '';

  const period = document.getElementById('m12Period').value;
  const params = {
    period: period,
    start_date: useCustomDates || period === 'custom' ? document.getElementById('m12StartDate').value : '',
    end_date: useCustomDates || period === 'custom' ? document.getElementById('m12EndDate').value : '',
    kelas_id: document.getElementById('m12Class').value,
    siswa_id: document.getElementById('m12Student').value,
    status: document.getElementById('m12Status').value,
    tahun_pelajaran_id: document.getElementById('m12Year').value,
    semester_id: document.getElementById('m12Semester').value,
    include_late: document.getElementById('m12IncludeLate').checked
  };

  m12SetLoading(true);

  google.script.run
    .withSuccessHandler(function(res) {
      m12SetLoading(false);
      if (!res || !res.success) {
        m12Alert(false, (res && res.message) || 'Gagal memuat laporan.');
        m12RenderReport();
        return;
      }
      M12_STATE.data = res;
      m12SyncOptions(res.options, res.meta);
      m12RenderReport();
    })
    .withFailureHandler(function(err) {
      m12SetLoading(false);
      m12Alert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
      m12RenderReport();
    })
    .getAttendanceReportData(m12GetToken(), params);
}

function m12SyncOptions(opts, meta) {
  if (!opts) return;
  const fill = function(id, items, valKey, labelKey, placeholder) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = `<option value="">${placeholder}</option>` + (items || []).map(function(it) {
      const label = it.nis ? `${it[labelKey]} (${it.nis})` : it[labelKey];
      return `<option value="${escapeHtml(it[valKey])}">${escapeHtml(label)}</option>`;
    }).join('');
    if (prev) sel.value = prev;
  };

  fill('m12Class', opts.classes, 'id', 'nama_kelas', 'Semua Kelas');
  fill('m12Student', opts.students, 'id', 'nama', 'Semua Siswa');
  fill('m12Year', opts.years, 'id', 'nama', 'Aktif');
  fill('m12Semester', opts.semesters, 'id', 'nama', 'Aktif');

  if (meta) {
    document.getElementById('m12StartDate').value = meta.start_date || '';
    document.getElementById('m12EndDate').value = meta.end_date || '';
    if (meta.tahun_pelajaran_id && !document.getElementById('m12Year').value) {
      document.getElementById('m12Year').value = meta.tahun_pelajaran_id;
    }
    if (meta.semester_id && !document.getElementById('m12Semester').value) {
      document.getElementById('m12Semester').value = meta.semester_id;
    }
  }
}

function m12RenderReport() {
  const data = M12_STATE.data;
  const thead = document.getElementById('m12Thead');
  const tbody = document.getElementById('m12Tbody');

  if (!data) {
    if (thead && tbody) {
      thead.innerHTML = '';
      tbody.innerHTML = '<tr><td style="text-align:center;padding:16px;">Belum ada data laporan.</td></tr>';
    }
    return;
  }

  const s = data.summary || {};
  document.getElementById('m12SumHadir').textContent = String(s.hadir || 0);
  document.getElementById('m12SumLate').textContent = String(s.terlambat || 0);
  document.getElementById('m12SumIzin').textContent = String(s.izin || 0);
  document.getElementById('m12SumSakit').textContent = String(s.sakit || 0);
  document.getElementById('m12SumAlpa').textContent = String(s.alpa || 0);
  document.getElementById('m12SumRate').textContent = String(s.persentase || 0) + '%';

  const meta = data.meta || {};
  document.getElementById('m12PrintMeta').textContent =
    `Periode: ${String(meta.period || '').toUpperCase()} | Rentang: ${meta.start_date || '-'} s/d ${meta.end_date || '-'} | Mode: ${M12_STATE.mode.toUpperCase()}`;

  if (M12_STATE.mode === 'kelas') {
    thead.innerHTML = '<tr><th>Kelas</th><th>Siswa</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Total</th><th>% Kehadiran</th></tr>';
    const rows = data.by_class || [];
    tbody.innerHTML = rows.length ? rows.map(function(r) {
      return `<tr><td><strong>${escapeHtml(r.kelas)}</strong></td><td>${r.jumlah_siswa}</td><td>${r.hadir}</td><td>${r.terlambat}</td><td>${r.izin}</td><td>${r.sakit}</td><td><strong>${r.alpa}</strong></td><td>${r.total}</td><td><strong>${r.persentase}%</strong></td></tr>`;
    }).join('') : '<tr><td colspan="9" style="text-align:center;padding:16px;">Tidak ada data.</td></tr>';
    return;
  }

  if (M12_STATE.mode === 'siswa') {
    thead.innerHTML = '<tr><th>Siswa</th><th>Kelas</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Total</th><th>% Kehadiran</th></tr>';
    const rows = data.by_student || [];
    tbody.innerHTML = rows.length ? rows.map(function(r) {
      return `<tr><td><strong>${escapeHtml(r.nama)}</strong><div style="font-size:11px;color:#64748b;">NIS: ${escapeHtml(r.nis || '-')}</div></td><td>${escapeHtml(r.kelas)}</td><td>${r.hadir}</td><td>${r.terlambat}</td><td>${r.izin}</td><td>${r.sakit}</td><td><strong>${r.alpa}</strong></td><td>${r.total}</td><td><strong>${r.persentase}%</strong></td></tr>`;
    }).join('') : '<tr><td colspan="9" style="text-align:center;padding:16px;">Tidak ada data.</td></tr>';
    return;
  }

  thead.innerHTML = '<tr><th>Tanggal</th><th>Jam</th><th>Siswa</th><th>Kelas</th><th>Sesi</th><th>Status</th><th>Metode</th><th>Keterangan</th></tr>';
  const logs = data.logs || [];
  tbody.innerHTML = logs.length ? logs.map(function(l) {
    return `<tr><td>${escapeHtml(l.tanggal)}</td><td>${escapeHtml(l.jam)}</td><td><strong>${escapeHtml(l.nama)}</strong></td><td>${escapeHtml(l.kelas)}</td><td>${escapeHtml(l.sesi)}</td><td><strong>${escapeHtml(l.status)}</strong></td><td>${escapeHtml(l.metode)}</td><td>${escapeHtml(l.keterangan || '-')}</td></tr>`;
  }).join('') : '<tr><td colspan="8" style="text-align:center;padding:16px;">Tidak ada log pada rentang ini.</td></tr>';
}

/* =========================================
   M13 - ABSENSI TERAKHIR
========================================= */

const M13_STATE = {
  loading: false,
  pollSec: 30,
  timerId: null,
  canCorrect: false,
  logs: [],
  optionsLoaded: false
};

function m13GetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function m13StopPolling() {
  if (M13_STATE.timerId) {
    clearInterval(M13_STATE.timerId);
    M13_STATE.timerId = null;
  }
}

function m13ResetPolling() {
  m13StopPolling();
  const dot = document.getElementById('m13LiveDot');
  if (dot) dot.classList.toggle('off', M13_STATE.pollSec <= 0);
  if (M13_STATE.pollSec > 0) {
    M13_STATE.timerId = setInterval(function() {
      if (!document.getElementById('m13TableBody')) {
        m13StopPolling();
        return;
      }
      m13Load(true);
    }, M13_STATE.pollSec * 1000);
  }
}

function m13RelativeTime(sortMs) {
  if (!sortMs) return '-';
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(sortMs)) / 1000));
  if (diffSec < 60) return diffSec + ' dtk lalu';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return diffMin + ' mnt lalu';
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + ' jam lalu';
  return Math.floor(diffHr / 24) + ' hr lalu';
}

function m13SetLoading(isLoading) {
  M13_STATE.loading = Boolean(isLoading);
  document.querySelectorAll('.m13-summary .m13-card').forEach(function(c) {
    c.classList.toggle('is-loading', M13_STATE.loading);
  });

  const tbody = document.getElementById('m13TableBody');
  if (M13_STATE.loading && tbody && !M13_STATE.logs.length) {
    tbody.innerHTML = Array.from({ length: 6 }, function() {
      return '<tr>' + Array.from({ length: 9 }, function() {
        return '<td><div class="m13-skel m13-skel-line"></div></td>';
      }).join('') + '</tr>';
    }).join('');
  }
}

function renderRecentAttendancePage() {
  const content = document.getElementById('pageContent');
  if (!content) return;
  setPageTitle('Absensi Terakhir');
  m13StopPolling();
  M13_STATE.optionsLoaded = false;

  content.innerHTML = `
    <div class="m13-page">
      <div class="m13-heading">
        <div>
          <span class="m9-eyebrow">M13 • FEED REAL-TIME</span>
          <h2><span class="m13-live-dot" id="m13LiveDot"></span>Absensi Terakhir</h2>
          <p>Pantau scan QR, input manual, dan koreksi kehadiran terbaru secara berurutan.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select id="m13PollSelect" class="m13-select">
            <option value="0">Auto-Refresh: Off</option>
            <option value="15">15 Detik</option>
            <option value="30" selected>30 Detik</option>
            <option value="60">60 Detik</option>
          </select>
          <button type="button" class="m13-btn m13-btn-light" id="m13RefreshBtn">
            <i class="bi bi-arrow-clockwise"></i> Muat Ulang
          </button>
        </div>
      </div>

      <div class="m13-summary">
        <div class="m13-card is-loading"><span>1 Jam Terakhir</span><strong id="m13Sum1h">0</strong><div class="m13-skel m13-skel-val"></div></div>
        <div class="m13-card is-loading"><span>Total Hari Ini</span><strong id="m13SumToday">0</strong><div class="m13-skel m13-skel-val"></div></div>
        <div class="m13-card is-loading"><span>Manual / Koreksi</span><strong id="m13SumManual">0</strong><div class="m13-skel m13-skel-val"></div></div>
        <div class="m13-card is-loading"><span>Update Terakhir</span><strong id="m13SumTime">--:--:--</strong><div class="m13-skel m13-skel-val"></div></div>
      </div>

      <section class="m13-panel">
        <div id="m13Alert"></div>
        <div class="m13-toolbar">
          <input type="search" id="m13Search" class="m13-input" placeholder="Cari nama siswa, NIS, kelas, atau sesi...">
          <select id="m13Class" class="m13-select"><option value="">Semua Kelas</option></select>
          <select id="m13Schedule" class="m13-select"><option value="">Semua Sesi</option></select>
          <select id="m13Status" class="m13-select">
            <option value="">Semua Status</option>
            <option value="Hadir">Hadir</option>
            <option value="Terlambat">Terlambat</option>
            <option value="Izin">Izin</option>
            <option value="Sakit">Sakit</option>
            <option value="Alpa">Alpa</option>
          </select>
          <select id="m13Method" class="m13-select">
            <option value="">Semua Metode</option>
            <option value="qr">qr</option>
            <option value="manual">manual</option>
            <option value="bk_monitoring">bk_monitoring</option>
          </select>
        </div>

        <div class="m13-table-wrap">
          <table class="m13-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Waktu</th>
                <th>Siswa</th>
                <th>Kelas</th>
                <th>Sesi</th>
                <th>Status</th>
                <th>Metode &amp; Operator</th>
                <th>Keterangan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="m13TableBody"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  document.getElementById('m13RefreshBtn').addEventListener('click', function() { m13Load(false); });
  document.getElementById('m13PollSelect').addEventListener('change', function() {
    M13_STATE.pollSec = Number(this.value || 0);
    m13ResetPolling();
  });

  ['m13Search', 'm13Class', 'm13Schedule', 'm13Status', 'm13Method'].forEach(function(id) {
    const el = document.getElementById(id);
    el.addEventListener(id === 'm13Search' ? 'input' : 'change', function() {
      m13Load(true);
    });
  });

  m13Load(false);
  m13ResetPolling();
}

function m13Load(silent) {
  if (M13_STATE.loading) return;
  if (!silent) m13SetLoading(true);

  const params = {
    limit: 80,
    q: (document.getElementById('m13Search') && document.getElementById('m13Search').value.trim()) || '',
    kelas_id: (document.getElementById('m13Class') && document.getElementById('m13Class').value) || '',
    pengaturan_absensi_id: (document.getElementById('m13Schedule') && document.getElementById('m13Schedule').value) || '',
    status: (document.getElementById('m13Status') && document.getElementById('m13Status').value) || '',
    metode: (document.getElementById('m13Method') && document.getElementById('m13Method').value) || ''
  };

  google.script.run
    .withSuccessHandler(function(res) {
      m13SetLoading(false);
      if (!res || !res.success) {
        const alertEl = document.getElementById('m13Alert');
        if (alertEl) {
          alertEl.innerHTML = `<div class="m10-alert error">${escapeHtml((res && res.message) || 'Gagal memuat absensi terakhir.')}</div>`;
        }
        return;
      }

      M13_STATE.canCorrect = Boolean(res.can_correct);
      M13_STATE.logs = res.logs || [];

      if (!M13_STATE.optionsLoaded && res.options) {
        const clsEl = document.getElementById('m13Class');
        const schEl = document.getElementById('m13Schedule');
        if (clsEl) {
          clsEl.innerHTML = '<option value="">Semua Kelas</option>' + (res.options.classes || []).map(function(c) {
            return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nama_kelas)}</option>`;
          }).join('');
        }
        if (schEl) {
          schEl.innerHTML = '<option value="">Semua Sesi</option>' + (res.options.schedules || []).map(function(s) {
            return `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nama_pengaturan)}</option>`;
          }).join('');
        }
        M13_STATE.optionsLoaded = true;
      }

      const sum = res.summary || {};
      document.getElementById('m13Sum1h').textContent = String(sum.last_1h || 0);
      document.getElementById('m13SumToday').textContent = String(sum.today_total || 0);
      document.getElementById('m13SumManual').textContent = String(sum.manual_or_correction || 0);
      document.getElementById('m13SumTime').textContent = String(sum.server_time || '--:--:--');

      m13RenderTable();
    })
    .withFailureHandler(function(err) {
      m13SetLoading(false);
      const alertEl = document.getElementById('m13Alert');
      if (alertEl) {
        alertEl.innerHTML = `<div class="m10-alert error">${escapeHtml((err && err.message) || 'Gagal menghubungi server.')}</div>`;
      }
    })
    .getRecentAttendanceLogs(m13GetToken(), params);
}

function m13RenderTable() {
  const tbody = document.getElementById('m13TableBody');
  if (!tbody) return;

  const logs = M13_STATE.logs || [];
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:18px;color:#64748b;">Belum ada log kehadiran yang cocok.</td></tr>';
    return;
  }

  tbody.innerHTML = logs.map(function(r, idx) {
    const statusRaw = String(r.status || 'Hadir');
    const slug = ['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].includes(statusRaw.toLowerCase())
      ? statusRaw.toLowerCase()
      : 'hadir';

    const canOpenCorrect = M13_STATE.canCorrect && r.id && typeof m10OpenCorrectModal === 'function';
    const actionHtml = canOpenCorrect
      ? `<button type="button" class="m10-action-btn" onclick="m13OpenCorrectFromFeed('${escapeHtml(r.id)}')">
           <i class="bi bi-pencil-square"></i> Koreksi
         </button>`
      : '-';

    return `
      <tr>
        <td><strong>${idx + 1}</strong></td>
        <td>
          <strong>${escapeHtml(r.jam || '-')}</strong>
          <span class="m13-rel">${escapeHtml(r.tanggal || '-')} • ${escapeHtml(m13RelativeTime(r.sort_ms))}</span>
        </td>
        <td>
          <strong>${escapeHtml(r.nama || 'Siswa')}</strong>
          ${r.nis ? `<span class="m13-rel">NIS: ${escapeHtml(r.nis)}</span>` : ''}
        </td>
        <td>${escapeHtml(r.kelas || '-')}</td>
        <td>${escapeHtml(r.sesi || '-')}</td>
        <td><span class="m10-status ${slug}">${escapeHtml(statusRaw)}</span></td>
        <td>
          <span class="m10-method-badge">${escapeHtml(r.metode || 'qr')}</span>
          <span class="m13-rel">Op: ${escapeHtml(r.operator_nama || '-')}</span>
        </td>
        <td>${escapeHtml(r.keterangan || '-')}</td>
        <td>${actionHtml}</td>
      </tr>
    `;
  }).join('');
}

function m13OpenCorrectFromFeed(recordId) {
  const target = (M13_STATE.logs || []).find(function(r) {
    return String(r.id) === String(recordId);
  });
  if (!target || typeof m10OpenCorrectModal !== 'function') return;

  m10OpenCorrectModal(recordId, target);
}

function ensureCorrectModal_() {
  let modal = document.getElementById('m10CorrectModal');
  if (modal) return modal;

  const host = document.getElementById('app') || document.body;
  if (!host) return null;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div class="m10-modal" id="m10CorrectModal">
      <div class="m10-modal-card">
        <div class="m10-modal-header">
          <div>
            <h4>Koreksi Absensi</h4>
            <p>Perubahan status dan keterangan akan dicatat beserta identitas operator.</p>
          </div>
          <button type="button" class="m10-modal-close" id="m10CloseCorrectBtn">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="m10-summary-box" id="m10CorrectMeta"></div>

        <form id="m10CorrectForm">
          <input type="hidden" id="m10CorrectId">

          <div class="m10-field" style="margin-bottom:12px;">
            <label for="m10CorrectStatus">Status Kehadiran Baru</label>
            <select id="m10CorrectStatus" class="m10-control" required>
              <option value="Hadir">Hadir</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Alpa">Alpa</option>
            </select>
          </div>

          <div class="m10-field">
            <label for="m10CorrectNote">Keterangan Koreksi</label>
            <input
              type="text"
              id="m10CorrectNote"
              class="m10-control"
              maxlength="200"
              placeholder="Alasan koreksi atau catatan tambahan..."
            >
          </div>

          <div class="m10-form-actions">
            <button type="button" class="m10-btn-secondary" id="m10CancelCorrectBtn">Batal</button>
            <button type="submit" class="m10-btn-primary" id="m10SaveCorrectBtn">
              <i class="bi bi-check-lg"></i>
              Simpan Koreksi
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  modal = wrapper.firstElementChild;
  host.appendChild(modal);

  document.getElementById('m10CloseCorrectBtn').addEventListener('click', m10CloseCorrectModal);
  document.getElementById('m10CancelCorrectBtn').addEventListener('click', m10CloseCorrectModal);
  document.getElementById('m10CorrectForm').addEventListener('submit', m10HandleCorrectSubmit);
  modal.addEventListener('click', function(ev) {
    if (ev.target === modal) m10CloseCorrectModal();
  });

  return modal;
}

/* =========================================
   KALENDER LIBUR
========================================= */

const HC_STATE = {
  items: [],
  classes: [],
  editingId: '',
  _fetching: false
};

const HOLIDAY_TOAST_CACHE = {
  m9: '',
  m10: ''
};

function hcGetToken() {
  return sessionStorage.getItem(AUTH_SESSION_KEY) || '';
}

function hcRenderBannerHtml(id) {
  const safeId = escapeHtml(id || 'hcHolidayBanner');
  return `
    <div class="hc-banner" id="${safeId}">
      <i class="bi bi-calendar-x-fill"></i>
      <div>
        <strong id="${safeId}Title">Sedang Libur</strong>
        <span id="${safeId}Desc"></span>
      </div>
    </div>
  `;
}

function hcApplyBanner(bannerId, info) {
  const box = document.getElementById(bannerId);
  if (!box) return;
  const titleEl = document.getElementById(bannerId + 'Title');
  const descEl = document.getElementById(bannerId + 'Desc');

  const source = (info && typeof info.holiday === 'object' && info.holiday)
    ? Object.assign({}, info, info.holiday)
    : info;

  if (!source || !source.is_holiday) {
    box.classList.remove('show');
    return;
  }

  const rawStart =
    source.tanggal_mulai ??
    source.tanggalMulai ??
    source.start_date ??
    source.startDate ??
    source.start ??
    source.date ??
    '';

  const rawEnd =
    source.tanggal_selesai ??
    source.tanggalSelesai ??
    source.end_date ??
    source.endDate ??
    source.end ??
    rawStart;

  const startTxt = (typeof normalizeIsoDate_ === 'function' && normalizeIsoDate_(rawStart)) || String(rawStart || '').trim();
  const endTxt = (typeof normalizeIsoDate_ === 'function' && normalizeIsoDate_(rawEnd)) || String(rawEnd || '').trim();

  let rangeTxt = 'Tidak tercatat';
  if (startTxt && endTxt) {
    rangeTxt = startTxt === endTxt ? startTxt : (startTxt + ' s/d ' + endTxt);
  } else if (startTxt || endTxt) {
    rangeTxt = startTxt || endTxt;
  }

  const category = String(source.category || source.kategori || 'sekolah').toUpperCase();

  if (titleEl) titleEl.textContent = source.message || source.nama_libur || 'Sedang Libur';
  if (descEl) {
    descEl.textContent = 'Periode: ' + rangeTxt + ' • Kategori: ' + category;
  }
  box.classList.add('show');
}

function hcCheckHolidayForPage(bannerId, dateStr, classId) {
  const token = hcGetToken();
  if (!token || typeof google === 'undefined' || !google.script || !google.script.run) return;

  google.script.run
    .withSuccessHandler(function(res) {
      hcApplyBanner(bannerId, res);
    })
    .withFailureHandler(function() {
      // Abaikan error banner agar tidak mengganggu alur utama
    })
    .getHolidayStatusForDate(dateStr || '', classId || '');
}

function renderHolidayCalendarPage() {
  const content = document.getElementById('pageContent');
  if (!content) return;
  setPageTitle('Kalender Libur');

  const role = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase();
  const isAdmin = role === 'admin';

  content.innerHTML = `
    <div class="hc-page">
      <div class="hc-heading">
        <div>
          <span class="m9-eyebrow">JADWAL • KALENDER LIBUR</span>
          <h2>Kalender Libur</h2>
          <p>Catat hari libur nasional, cuti bersama, atau libur sekolah. Keterangan otomatis muncul di Scan &amp; Manual.</p>
        </div>
        <button type="button" class="m12-btn m12-btn-light" id="hcRefreshBtn">
          <i class="bi bi-arrow-clockwise"></i> Muat Ulang
        </button>
      </div>

      ${hcRenderBannerHtml('hcTodayBanner')}
      <div id="hcAlert"></div>

      ${isAdmin ? `
        <section class="hc-panel">
          <h3 id="hcFormTitle" style="margin:0 0 12px;font-size:15px;">Tambah Hari Libur</h3>
          <form id="hcForm">
            <input type="hidden" id="hcId">
            <div class="hc-form-grid">
              <div class="hc-field">
                <label for="hcStart">Tanggal Mulai</label>
                <input type="date" id="hcStart" class="hc-input" required>
              </div>
              <div class="hc-field">
                <label for="hcEnd">Tanggal Selesai</label>
                <input type="date" id="hcEnd" class="hc-input" required>
              </div>
              <div class="hc-field">
                <label for="hcCategory">Kategori</label>
                <select id="hcCategory" class="hc-select">
                  <option value="sekolah">Libur Sekolah</option>
                  <option value="nasional">Libur Nasional</option>
                  <option value="cuti">Cuti Bersama</option>
                  <option value="semester">Libur Semester</option>
                </select>
              </div>
              <div class="hc-field">
                <label for="hcName">Nama Hari Libur</label>
                <input type="text" id="hcName" class="hc-input" required placeholder="Contoh: Libur Semester Ganjil">
              </div>
              <div class="hc-field">
                <label for="hcClass">Cakupan Kelas</label>
                <select id="hcClass" class="hc-select"><option value="SEMUA">Semua Kelas</option></select>
              </div>
              <div class="hc-field">
                <label for="hcNote">Keterangan (Tampil di Scan/Manual)</label>
                <input type="text" id="hcNote" class="hc-input" placeholder="Contoh: Kegiatan belajar mengajar ditiadakan">
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:10px;flex-wrap:wrap;">
              <label style="font-size:12px;display:inline-flex;align-items:center;gap:6px;">
                <input type="checkbox" id="hcActive" checked> Aktif
              </label>
              <div style="display:flex;gap:8px;">
                <button type="button" class="m12-btn m12-btn-light" id="hcCancelBtn">Reset</button>
                <button type="submit" class="m12-btn m12-btn-primary" id="hcSaveBtn">
                  <i class="bi bi-check-lg"></i> Simpan
                </button>
              </div>
            </div>
          </form>
        </section>
      ` : ''}

      <section class="hc-panel">
        <div class="hc-toolbar">
          <input type="search" id="hcSearch" class="hc-input" style="flex:1;min-width:200px;" placeholder="Cari nama libur, keterangan, atau kelas...">
          <input type="number" id="hcYear" class="hc-input" style="width:120px;" placeholder="Tahun (2026)">
          <select id="hcStatus" class="hc-select">
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>

        <div class="hc-table-wrap">
          <table class="hc-table">
            <thead>
              <tr>
                <th>Periode</th>
                <th>Nama Libur</th>
                <th>Kategori</th>
                <th>Kelas</th>
                <th>Keterangan</th>
                <th>Status</th>
                ${isAdmin ? '<th>Aksi</th>' : ''}
              </tr>
            </thead>
            <tbody id="hcTbody">
              <tr><td colspan="${isAdmin ? 7 : 6}" style="text-align:center;padding:16px;">Memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  document.getElementById('hcRefreshBtn')?.addEventListener('click', hcLoad);
  ['hcSearch', 'hcYear', 'hcStatus'].forEach(function(id) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(id === 'hcSearch' ? 'input' : 'change', hcLoad);
  });

  if (isAdmin) {
    document.getElementById('hcForm')?.addEventListener('submit', hcSubmit);
    document.getElementById('hcCancelBtn')?.addEventListener('click', hcResetForm);
    document.getElementById('hcStart')?.addEventListener('change', function() {
      this.setCustomValidity?.('');
      const endEl = document.getElementById('hcEnd');
      if (endEl && !endEl.value) endEl.value = this.value;
    });
    document.getElementById('hcEnd')?.addEventListener('change', function() {
      this.setCustomValidity?.('');
    });
  }

  hcLoad();
}

function hcAlert(ok, msg) {
  const el = document.getElementById('hcAlert');
  if (!el) return;
  el.innerHTML = `<div class="m10-alert ${ok ? 'success' : 'error'}">${escapeHtml(msg)}</div>`;
}

function hcResetForm() {
  HC_STATE.editingId = '';
  const idEl = document.getElementById('hcId');
  const titleEl = document.getElementById('hcFormTitle');
  const startEl = document.getElementById('hcStart');
  const endEl = document.getElementById('hcEnd');
  if (idEl) idEl.value = '';
  if (titleEl) titleEl.textContent = 'Tambah Hari Libur';
  startEl?.setCustomValidity?.('');
  endEl?.setCustomValidity?.('');
  const form = document.getElementById('hcForm');
  if (form) form.reset();
  const classEl = document.getElementById('hcClass');
  if (classEl) classEl.value = 'SEMUA';
  const activeEl = document.getElementById('hcActive');
  if (activeEl) activeEl.checked = true;
}

function hcLoad() {
  const params = {
    q: (document.getElementById('hcSearch')?.value || '').trim(),
    year: (document.getElementById('hcYear')?.value || '').trim(),
    status: document.getElementById('hcStatus')?.value || ''
  };

  google.script.run
    .withSuccessHandler(function(res) {
      if (!res || !res.success) {
        hcAlert(false, (res && res.message) || 'Gagal memuat kalender libur.');
        return;
      }
      HC_STATE.items = res.items || [];
      HC_STATE.classes = res.classes || [];
      hcApplyBanner('hcTodayBanner', res.today_holiday);

      const classSel = document.getElementById('hcClass');
      if (classSel) {
        const prev = classSel.value || 'SEMUA';
        classSel.innerHTML = '<option value="SEMUA">Semua Kelas</option>' + HC_STATE.classes.map(function(c) {
          return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nama_kelas)}</option>`;
        }).join('');
        classSel.value = Array.from(classSel.options).some(o => o.value === prev) ? prev : 'SEMUA';
      }

      hcRenderTable();
    })
    .withFailureHandler(function(err) {
      hcAlert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .getHolidayCalendarList(hcGetToken(), params);
}

function hcRenderTable() {
  const tbody = document.getElementById('hcTbody');
  if (!tbody) return;
  const isAdmin = String((M4_CURRENT_USER && M4_CURRENT_USER.role) || '').toLowerCase() === 'admin';
  const items = HC_STATE.items || [];

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="${isAdmin ? 7 : 6}" style="text-align:center;padding:16px;color:#64748b;">Belum ada jadwal libur.</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(function(it) {
    const periode = it.tanggal_mulai === it.tanggal_selesai
      ? it.tanggal_mulai
      : (it.tanggal_mulai + ' s/d ' + it.tanggal_selesai);
    const statusBadge = it.aktif
      ? '<span class="m6-status active">Aktif</span>'
      : '<span class="m6-status inactive">Nonaktif</span>';

    const actions = isAdmin
      ? `<td>
           <button type="button" class="m10-action-btn" data-hc-action="edit" data-id="${escapeHtml(it.id)}">Edit</button>
           <button type="button" class="m10-action-btn" style="color:#b91c1c;" data-hc-action="delete" data-id="${escapeHtml(it.id)}">Hapus</button>
         </td>`
      : '';

    return `
      <tr>
        <td><strong>${escapeHtml(periode)}</strong></td>
        <td><strong>${escapeHtml(it.nama_libur)}</strong></td>
        <td>${escapeHtml(it.kategori)}</td>
        <td>${escapeHtml(it.kelas_nama)}</td>
        <td>${escapeHtml(it.keterangan || '-')}</td>
        <td>${statusBadge}</td>
        ${actions}
      </tr>
    `;
  }).join('');

  if (!tbody.dataset.hcDelegated) {
    tbody.dataset.hcDelegated = '1';
    tbody.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-hc-action]');
      if (!btn) return;
      const id = btn.dataset.id || '';
      if (btn.dataset.hcAction === 'edit') {
        hcEdit(id);
      } else if (btn.dataset.hcAction === 'delete') {
        hcDelete(id);
      }
    });
  }
}

function hcEdit(id) {
  const it = (HC_STATE.items || []).find(function(r) { return String(r.id) === String(id); });
  if (!it) return;
  HC_STATE.editingId = it.id;
  const titleEl = document.getElementById('hcFormTitle');
  if (titleEl) titleEl.textContent = 'Edit Hari Libur';
  document.getElementById('hcId').value = it.id;
  document.getElementById('hcStart').value = normalizeIsoDate_(it.tanggal_mulai) || '';
  document.getElementById('hcEnd').value = normalizeIsoDate_(it.tanggal_selesai) || '';
  document.getElementById('hcCategory').value = it.kategori || 'sekolah';
  document.getElementById('hcName').value = it.nama_libur || '';
  document.getElementById('hcClass').value = it.kelas_id || 'SEMUA';
  document.getElementById('hcNote').value = it.keterangan || '';
  document.getElementById('hcActive').checked = !!it.aktif;
}

function normalizeIsoDate_(value) {
  if (!value) return '';

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const raw = String(value).trim();

  let m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() === month - 1 &&
      dt.getUTCDate() === day
    ) {
      return raw;
    }
    return '';
  }

  m = raw.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() === month - 1 &&
      dt.getUTCDate() === day
    ) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function isValidIsoDate(value) {
  return Boolean(normalizeIsoDate_(value));
}

function hcSubmit(event) {
  if (event && typeof event.preventDefault === 'function') {
    event.preventDefault();
  }

  const startInput =
    document.getElementById('hcStart') ||
    document.getElementById('hcTanggalMulai') ||
    document.getElementById('hcStartDate');
  const endInput =
    document.getElementById('hcEnd') ||
    document.getElementById('hcTanggalSelesai') ||
    document.getElementById('hcEndDate');
  const saveBtn = document.getElementById('hcSaveBtn');

  if (startInput?.validity?.badInput || endInput?.validity?.badInput) {
    const msg = 'Tanggal belum lengkap atau tidak valid.';
    hcAlert(false, msg);
    if (typeof showToast === 'function') showToast(msg, 'error');
    (startInput?.validity?.badInput ? startInput : endInput)?.focus();
    return;
  }

  const tanggalMulai = normalizeIsoDate_(startInput?.value);
  const rawEnd = (endInput?.value || '').trim();
  const tanggalSelesai = rawEnd ? normalizeIsoDate_(rawEnd) : tanggalMulai;

  if (!tanggalMulai || !tanggalSelesai) {
    const msg = 'Tanggal mulai dan tanggal selesai wajib diisi dengan tanggal yang valid.';
    hcAlert(false, msg);
    if (typeof showToast === 'function') showToast(msg, 'error');
    (!tanggalMulai ? startInput : endInput)?.focus();
    return;
  }

  if (tanggalSelesai < tanggalMulai) {
    const msg = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
    hcAlert(false, msg);
    if (typeof showToast === 'function') showToast(msg, 'error');
    endInput?.setCustomValidity?.(msg);
    endInput?.reportValidity?.();
    endInput?.focus();
    return;
  }

  startInput?.setCustomValidity?.('');
  endInput?.setCustomValidity?.('');

  if (startInput && startInput.value !== tanggalMulai) {
    startInput.value = tanggalMulai;
  }
  if (endInput && endInput.value !== tanggalSelesai) {
    endInput.value = tanggalSelesai;
  }

  const namaLibur = (document.getElementById('hcName')?.value || '').trim();
  if (!namaLibur) {
    const msg = 'Nama hari libur wajib diisi.';
    hcAlert(false, msg);
    document.getElementById('hcName')?.focus();
    return;
  }

  const payload = {
    id: (document.getElementById('hcId')?.value || '').trim(),
    tanggal_mulai: tanggalMulai,
    tanggal_selesai: tanggalSelesai,
    kategori: document.getElementById('hcCategory')?.value || 'sekolah',
    nama_libur: namaLibur,
    kelas_id: document.getElementById('hcClass')?.value || 'SEMUA',
    keterangan: (document.getElementById('hcNote')?.value || '').trim(),
    aktif: Boolean(document.getElementById('hcActive')?.checked)
  };

  if (saveBtn) saveBtn.disabled = true;

  google.script.run
    .withSuccessHandler(function(res) {
      if (saveBtn) saveBtn.disabled = false;
      hcAlert(!!(res && res.success), (res && res.message) || 'Selesai.');
      if (res && res.success) {
        hcResetForm();
        hcLoad();
      }
    })
    .withFailureHandler(function(err) {
      if (saveBtn) saveBtn.disabled = false;
      hcAlert(false, err && err.message ? err.message : 'Gagal menghubungi server.');
    })
    .saveHolidayCalendar(hcGetToken(), payload);
}

function getMatchingHolidays(dateStr, kelasId) {
  const normalizedDate = normalizeIsoDate_(dateStr);
  if (!normalizedDate) return [];

  const items = Array.isArray(HC_STATE.items) ? HC_STATE.items : [];
  const targetClass = kelasId !== undefined && kelasId !== null && String(kelasId) !== ''
    ? String(kelasId)
    : '';

  return items.filter(function(item) {
    if (!item || item.aktif === false || String(item.aktif).toLowerCase() === 'false') {
      return false;
    }

    const start = normalizeIsoDate_(item.tanggal_mulai);
    const end = normalizeIsoDate_(item.tanggal_selesai || item.tanggal_mulai);
    if (!start || !end) return false;

    if (normalizedDate < start || normalizedDate > end) return false;

    if (
      item.kelas_id !== undefined &&
      item.kelas_id !== null &&
      String(item.kelas_id) !== '' &&
      String(item.kelas_id).toUpperCase() !== 'SEMUA'
    ) {
      if (targetClass && String(item.kelas_id) !== targetClass) return false;
    }

    return true;
  });
}

function formatHolidayWarningText(dateStr, holidays) {
  const names = holidays
    .map(function(h) {
      const label = h.nama_libur || h.kategori || 'Libur';
      const scope = h.kelas_nama ? ` (${h.kelas_nama})` : '';
      return `${label}${scope}`;
    })
    .filter(Boolean);

  const summary = names.length ? names.join(', ') : 'Hari libur terdaftar';
  return `Peringatan lunak: Tanggal ${dateStr} tercatat sebagai hari libur (${summary}). Absensi tetap bisa diproses—pastikan memang ada kegiatan.`;
}

function hcDelete(id) {
  if (!confirm('Hapus data kalender libur ini?')) return;
  google.script.run
    .withSuccessHandler(function(res) {
      hcAlert(!!(res && res.success), (res && res.message) || 'Selesai.');
      if (res && res.success) hcLoad();
    })
    .withFailureHandler(function(err) {
      hcAlert(false, err && err.message ? err.message : 'Gagal menghapus.');
    })
    .deleteHolidayCalendar(hcGetToken(), id);
}

function syncHolidaySoftWarning(options) {
  const {
    scope,
    dateStr,
    kelasId,
    containerId,
    toastOnce = true
  } = options || {};

  const box = document.getElementById(containerId);
  const holidays = getMatchingHolidays(dateStr, kelasId);

  if (!holidays.length) {
    if (box) {
      box.innerHTML = '';
      box.hidden = true;
    }
    if (scope && HOLIDAY_TOAST_CACHE[scope] !== undefined) {
      HOLIDAY_TOAST_CACHE[scope] = '';
    }
    return [];
  }

  const text = formatHolidayWarningText(dateStr, holidays);

  if (box) {
    box.hidden = false;
    box.innerHTML = `
      <div class="soft-warning-box" role="status" style="display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border-radius:8px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;font-size:13px;margin-top:8px;">
        <i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
        <span>${escapeHtml(text)}</span>
      </div>
    `;
  }

  const cacheKey = `${dateStr}|${kelasId || ''}`;
  if (toastOnce && scope && HOLIDAY_TOAST_CACHE[scope] !== cacheKey) {
    HOLIDAY_TOAST_CACHE[scope] = cacheKey;
    if (typeof showToast === 'function') {
      showToast(`Tanggal ${dateStr} masuk kalender libur (peringatan lunak).`, 'warning');
    }
  }

  return holidays;
}

/* =========================================
   M6 - IMPORT / EXPORT CSV & EXCEL
========================================= */

const M6_IMPORT_STATE = {
  rows: [],
  validCount: 0,
  errorCount: 0,
  importing: false
};

function m6CsvEscape_(val) {
  const s = String(val ?? '');
  if (/[",\n\r;]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function m6DownloadFile_(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType || 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
}

function downloadM6StudentTemplateCsv() {
  const headers = [
    'nis', 'nisn', 'nama', 'jenis_kelamin',
    'tempat_lahir', 'tanggal_lahir', 'alamat',
    'no_hp', 'email', 'tahun_pelajaran', 'kelas', 'status'
  ];
  const sample = [
    '2026001', '0098765432', 'Ahmad Fauzi', 'L',
    'Bojonegoro', '2013-05-14', 'Jl. Raya Baureno No. 10',
    '081234567890', 'ahmad@example.com', '2026/2027', '7A', 'aktif'
  ];
  const csv = '\uFEFF' + [headers.map(m6CsvEscape_).join(','), sample.map(m6CsvEscape_).join(',')].join('\r\n');
  m6DownloadFile_('template_siswa_m6.csv', csv);
}

function exportM6Csv() {
  const entity = M6_STATE.entity;
  const items = Array.isArray(M6_STATE.items) ? M6_STATE.items : [];
  if (!items.length) {
    showToast('Tidak ada data untuk di-export.', 'warning');
    return;
  }

  let cols = [];
  if (entity === 'siswa') {
    cols = ['nis', 'nisn', 'nama', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir', 'alamat', 'no_hp', 'email', 'nama_kelas', 'nama_tahun_pelajaran', 'status'];
  } else if (entity === 'kelas') {
    cols = ['nama_kelas', 'tingkat', 'wali_kelas', 'nama_tahun_pelajaran', 'aktif'];
  } else if (entity === 'semester') {
    cols = ['nama_semester', 'nama_tahun_pelajaran', 'tanggal_mulai', 'tanggal_selesai', 'aktif'];
  } else {
    cols = ['nama_tahun_pelajaran', 'tanggal_mulai', 'tanggal_selesai', 'aktif'];
  }

  const lines = [
    cols.map(m6CsvEscape_).join(','),
    ...items.map(function(row) {
      return cols.map(function(k) { return m6CsvEscape_(row[k]); }).join(',');
    })
  ];

  const today = new Date().toISOString().slice(0, 10);
  m6DownloadFile_(`master_${entity}_${today}.csv`, '\uFEFF' + lines.join('\r\n'));
  showToast(`Export CSV ${entity} (${items.length} baris) berhasil.`, 'success');
}

function m6DetectDelimiter_(line) {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let maxCount = -1;

  candidates.forEach(function(delimiter) {
    let count = 0;
    let quoted = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];

      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === delimiter && !quoted) {
        count++;
      }
    }

    if (count > maxCount) {
      maxCount = count;
      best = delimiter;
    }
  });

  return best;
}

function m6ParseCsvText_(text) {
  const clean = String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\u00A0/g, ' ');

  if (!clean.trim()) return [];

  const firstLine = clean
    .split(/\r\n|\n|\r/)
    .find(function(line) {
      return line.trim() !== '';
    }) || '';

  const delim = m6DetectDelimiter_(firstLine);

  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cur.trim());
      cur = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cur.trim());
      if (row.some(function(v) { return v !== ''; })) {
        rows.push(row);
      }
      row = [];
      cur = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cur.trim());
      if (row.some(function(v) { return v !== ''; })) {
        rows.push(row);
      }
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }

  if (cur.length || row.length) {
    row.push(cur.trim());
    if (row.some(function(v) { return v !== ''; })) {
      rows.push(row);
    }
  }

  if (rows.length < 2) return [];

  // Bersihkan kolom kosong di ujung format Markdown.
  if (delim === '|') {
    rows.forEach(function(r) {
      if (r.length && r[0] === '') r.shift();
      if (r.length && r[r.length - 1] === '') r.pop();
    });
  }

  // Hilangkan baris pemisah Markdown: | --- | --- |
  const dataRows = rows.filter(function(r, index) {
    if (index === 0) return true;

    return !r.every(function(cell) {
      return /^:?-{3,}:?$/.test(String(cell).trim());
    });
  });

  const headers = dataRows[0].map(function(h) {
    return m6NormalizeHeaderKey_(h);
  });

  return dataRows.slice(1).map(function(cells, idx) {
    const obj = {
      _rowNumber: idx + 2
    };

    headers.forEach(function(h, cIdx) {
      if (!h) return;

      obj[h] = String(
        cells[cIdx] !== undefined ? cells[cIdx] : ''
      ).replace(/\u00A0/g, ' ').trim();
    });

    return obj;
  });
}

function m6NormalizeHeaderKey_(h) {
  const key = String(h || '')
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9/]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const map = {
    'no_induk': 'nis',
    'nomor_induk': 'nis',
    'nomor_induk_siswa': 'nis',
    'nis_siswa': 'nis',

    'nama_siswa': 'nama',
    'nama_lengkap': 'nama',
    'nama_lengkap_siswa': 'nama',

    'jk': 'jenis_kelamin',
    'l/p': 'jenis_kelamin',
    'l_p': 'jenis_kelamin',
    'gender': 'jenis_kelamin',

    'kelas_id': 'kelas',
    'nama_kelas': 'kelas',
    'rombel': 'kelas',

    'tahun_ajaran': 'tahun_pelajaran',
    'tahun_pelajaran_id': 'tahun_pelajaran',
    'nama_tahun_pelajaran': 'tahun_pelajaran',

    'hp': 'no_hp',
    'no_wa': 'no_hp',
    'telepon': 'no_hp'
  };

  return map[key] || key;
}

function m6NormalizeGender_(val) {
  const v = String(val || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');

  if (['L', 'LAKI-LAKI', 'LAKI LAKI', 'LK', 'MALE'].includes(v)) {
    return 'L';
  }

  if (['P', 'PEREMPUAN', 'WANITA', 'PR', 'FEMALE'].includes(v)) {
    return 'P';
  }

  return '';
}

function m6NormalizeText_(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function m6ResolveRefs_(rawRow) {
  const refs = M6_STATE.references || {};
  const years = Array.isArray(refs.tahun) ? refs.tahun : [];
  const classes = Array.isArray(refs.kelas) ? refs.kelas : [];

  const norm = {};
  Object.keys(rawRow || {}).forEach(function(k) {
    if (k === '_rowNumber') return;
    norm[m6NormalizeHeaderKey_(k)] = rawRow[k];
  });

  const genderNorm = m6NormalizeGender_(norm.jenis_kelamin);
  const classRaw = String(norm.kelas || '').trim();
  const classRawNorm = m6NormalizeText_(classRaw);

  const yearRaw = String(norm.tahun_pelajaran || '').trim();
  const matchedYear = years.find(function(y) {
    return String(y.id) === yearRaw || String(y.nama || '').toLowerCase() === yearRaw.toLowerCase();
  }) || years.find(function(y) { return y.aktif; });

  const yearId = matchedYear ? String(matchedYear.id) : '';

  const matchedClass = classes.find(function(c) {
    const classId = String(c.id || '').trim();
    const className = m6NormalizeText_(c.nama);
  
    const sameYear =
      !yearId ||
      !c.tahunPelajaranId ||
      String(c.tahunPelajaranId) === yearId;
  
    return sameYear && (
      classId === classRaw ||
      className === classRawNorm
    );
  }) || classes.find(function(c) {
    const classId = String(c.id || '').trim();
    const className = m6NormalizeText_(c.nama);
  
    return classId === classRaw ||
      className === classRawNorm;
  });

  return {
    _rowNumber: rawRow._rowNumber,
    nis: String(norm.nis || '').trim(),
    nisn: String(norm.nisn || '').replace(/\D/g, '').trim(),
    nama: String(norm.nama || '').trim(),
    jenis_kelamin: genderNorm,
    tempat_lahir: String(norm.tempat_lahir || '').trim(),
    tanggal_lahir: String(norm.tanggal_lahir || '').trim(),
    alamat: String(norm.alamat || '').trim(),
    no_hp: String(norm.no_hp || '').trim(),
    email: String(norm.email || '').trim(),
    tahun_pelajaran_id: yearId,
    tahun_pelajaran_label: matchedYear ? matchedYear.nama : yearRaw,
    kelas_id: matchedClass ? String(matchedClass.id) : '',
    kelas_label: matchedClass ? matchedClass.nama : classRaw,
    status: (String(norm.status || 'aktif').toLowerCase() || 'aktif')
  };
}

function m6ValidateStudentRows_(rawRows) {
  const seenNis = new Set();
  const seenNisn = new Set();

  return rawRows.map(function(raw) {
    const row = m6ResolveRefs_(raw);
    const errors = [];

    if (!row.nis) {
      errors.push('NIS wajib diisi');
    } else if (seenNis.has(row.nis)) {
      errors.push('NIS duplikat di file');
    } else {
      seenNis.add(row.nis);
    }

    if (row.nisn) {
      if (!/^\d{10}$/.test(row.nisn)) {
        errors.push('NISN harus 10 digit angka');
      } else if (seenNisn.has(row.nisn)) {
        errors.push('NISN duplikat di file');
      } else {
        seenNisn.add(row.nisn);
      }
    }

    if (!row.nama || row.nama.length < 2) {
      errors.push('Nama wajib diisi');
    }

    if (!['L', 'P'].includes(row.jenis_kelamin)) {
      errors.push('Jenis kelamin harus L atau P');
    }

    if (!row.tahun_pelajaran_id) {
      errors.push('Tahun pelajaran tidak cocok');
    }

    if (!row.kelas_id) {
      errors.push('Kelas tidak ditemukan/tidak cocok');
    }

    if (!['aktif', 'lulus', 'keluar'].includes(row.status)) {
      errors.push('Status harus aktif/lulus/keluar');
    }

    return Object.assign({}, row, {
      _valid: errors.length === 0,
      _errors: errors
    });
  });
}

async function handleM6ImportFileChange(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;

  if (!M6_STATE.references) {
    showToast('Memuat referensi kelas & tahun pelajaran dulu...', 'info');
    loadM6Data();
    return;
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  let rawRows = [];

  try {
    if (ext === 'csv') {
      const text = await file.text();
      rawRows = m6ParseCsvText_(text);
      console.log('CSV HEADER:', Object.keys(rawRows[0] || {}));
      console.log('CSV DATA:', rawRows[0]);
      console.log('REFERENSI KELAS:', M6_STATE.references?.kelas);
      console.log('REFERENSI TAHUN:', M6_STATE.references?.tahun);
    } else if (ext === 'xlsx' || ext === 'xls') {
      if (typeof XLSX === 'undefined') {
        showToast('Library XLSX belum dimuat. Gunakan file CSV atau muat SheetJS.', 'warning');
        return;
      }
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      rawRows = jsonRows.map(function(r, idx) {
        return Object.assign({ _rowNumber: idx + 2 }, r);
      });
    } else {
      showToast('Format file tidak didukung. Pilih .csv, .xlsx, atau .xls.', 'error');
      return;
    }
  } catch (err) {
    showToast('Gagal membaca file: ' + (err?.message || err), 'error');
    return;
  }

  if (!rawRows.length) {
    showToast('File kosong atau tidak memiliki baris data.', 'warning');
    return;
  }

  const validated = m6ValidateStudentRows_(rawRows);
  M6_IMPORT_STATE.rows = validated;
  M6_IMPORT_STATE.validCount = validated.filter(r => r._valid).length;
  M6_IMPORT_STATE.errorCount = validated.length - M6_IMPORT_STATE.validCount;

  renderM6ImportPreview();
}

function renderM6ImportPreview() {
  const container = document.getElementById('m6ImportPreviewContainer');
  if (!container) return;

  const { rows, validCount, errorCount, importing } = M6_IMPORT_STATE;
  if (!rows.length) {
    container.innerHTML = '';
    return;
  }

  const bodyRows = rows.map(function(r) {
    const badge = r._valid
      ? '<span class="m6-status active">Valid</span>'
      : `<span class="m6-status inactive" title="${escapeHtml(r._errors.join('; '))}">Error</span>`;
    const note = r._valid ? '-' : escapeHtml(r._errors.join(', '));

    return `
      <tr>
        <td>${r._rowNumber}</td>
        <td>${escapeHtml(r.nis || '-')}</td>
        <td>${escapeHtml(r.nisn || '-')}</td>
        <td>${escapeHtml(r.nama || '-')}</td>
        <td>${escapeHtml(r.jenis_kelamin || '-')}</td>
        <td>${escapeHtml(r.kelas_label || '-')}</td>
        <td>${badge}</td>
        <td style="color:#b91c1c;font-size:12px;">${note}</td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="m6-form-card" style="margin-top:14px;">
      <div class="m6-form-heading">
        <div>
          <h3>Preview Import Siswa (${rows.length} baris)</h3>
          <p>Valid: <strong>${validCount}</strong> • Error: <strong>${errorCount}</strong></p>
        </div>
        <button type="button" class="m6-close-btn" id="m6CloseImportPreview">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>

      <div class="m6-table-scroll" style="max-height:320px;overflow:auto;">
        <table class="m6-table">
          <thead>
            <tr>
              <th>Baris</th><th>NIS</th><th>NISN</th><th>Nama</th>
              <th>L/P</th><th>Kelas</th><th>Status</th><th>Catatan Validasi</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>

      <div class="m6-form-actions" style="margin-top:12px;">
        <button type="button" class="m6-secondary-btn" id="m6CancelImportBtn" ${importing ? 'disabled' : ''}>
          Batal
        </button>
        <button type="button" class="m6-primary-btn" id="m6CommitImportBtn" ${importing || validCount === 0 ? 'disabled' : ''}>
          <i class="bi bi-cloud-upload"></i>
          ${importing ? 'Mengimpor...' : `Impor ${validCount} Baris Valid`}
        </button>
      </div>
    </div>
  `;

  document.getElementById('m6CloseImportPreview')?.addEventListener('click', closeM6ImportPreview);
  document.getElementById('m6CancelImportBtn')?.addEventListener('click', closeM6ImportPreview);
  document.getElementById('m6CommitImportBtn')?.addEventListener('click', commitM6StudentImport);
}

function closeM6ImportPreview() {
  M6_IMPORT_STATE.rows = [];
  M6_IMPORT_STATE.validCount = 0;
  M6_IMPORT_STATE.errorCount = 0;
  M6_IMPORT_STATE.importing = false;
  const container = document.getElementById('m6ImportPreviewContainer');
  if (container) container.innerHTML = '';
}

function commitM6StudentImport() {
  const validRows = M6_IMPORT_STATE.rows.filter(r => r._valid).map(function(r) {
    return {
      nis: r.nis,
      nisn: r.nisn,
      nama: r.nama,
      jenis_kelamin: r.jenis_kelamin,
      tempat_lahir: r.tempat_lahir,
      tanggal_lahir: r.tanggal_lahir,
      alamat: r.alamat,
      no_hp: r.no_hp,
      email: r.email,
      tahun_pelajaran_id: r.tahun_pelajaran_id,
      kelas_id: r.kelas_id,
      status: r.status
    };
  });

  if (!validRows.length) return;

  const token = sessionStorage.getItem(AUTH_SESSION_KEY);
  const BATCH_SIZE = 25;
  const batches = [];
  for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
    batches.push(validRows.slice(i, i + BATCH_SIZE));
  }

  M6_IMPORT_STATE.importing = true;
  renderM6ImportPreview();

  let imported = 0;
  let failed = 0;

  function runBatch(index) {
    if (index >= batches.length) {
      M6_IMPORT_STATE.importing = false;
      showToast(`Import selesai: ${imported} berhasil${failed ? ', ' + failed + ' gagal' : ''}.`, failed ? 'warning' : 'success');
      closeM6ImportPreview();
      loadM6Data();
      return;
    }

    google.script.run
      .withSuccessHandler(function(res) {
        if (res && res.success) {
          imported += Number(res.importedCount || batches[index].length);
        } else {
          failed += batches[index].length;
        }
        runBatch(index + 1);
      })
      .withFailureHandler(function() {
        failed += batches[index].length;
        runBatch(index + 1);
      })
      .importMasterStudentsBatch(token, batches[index]);
  }

  runBatch(0);
}
