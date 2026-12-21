(function () {
  const AUTH = window.RUTAPAY_AUTH;
  let currentUser = null;
  let currentStage = 'splash'; // splash | auth | hub | taxi | parking
  let authMode = 'login'; // login | register
  let authAlert = '';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, variant = 'green') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }
  window.RUTAPAY_TOAST = showToast;

  function openShellSheet(html) {
    window.RUTAPAY_TAXI_SHEET_ACTIVE = false;
    const backdrop = document.getElementById('sheetBackdrop');
    const body = document.getElementById('sheetBody');
    body.innerHTML = html;
    backdrop.classList.remove('hidden');
  }

  function closeShellSheet() {
    document.getElementById('sheetBackdrop').classList.add('hidden');
  }

  function showStage(stage) {
    currentStage = stage;
    const ids = {
      splash: 'stageSplash',
      auth: 'stageAuth',
      hub: 'stageHub',
      taxi: 'moduleTaxi',
      parking: 'moduleParking'
    };
    Object.entries(ids).forEach(([key, id]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', key !== stage);
    });
    const shell = document.getElementById('appShell');
    if (shell) {
      shell.dataset.stage = stage;
    }
  }

  function renderAuthScreen() {
    const root = document.getElementById('stageAuth');
    if (!root) return;

    const demoAccounts = AUTH.getDemoAccounts();

    root.innerHTML = `
      <div class="auth-screen">
        <div class="auth-hero">
          <div class="brand-logo brand-logo-lg" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"/>
              <path d="M9 12l2 2 4-4"/>
            </svg>
          </div>
          <h1 class="auth-brand">RutaPay</h1>
          <p class="auth-tagline">Movilidad y estacionamientos aliados en un solo lugar</p>
        </div>

        <div class="card auth-card">
          <div class="auth-mode-tabs" role="tablist">
            <button type="button" class="auth-mode-tab ${authMode === 'login' ? 'active' : ''}" data-auth-mode="login">Iniciar sesión</button>
            <button type="button" class="auth-mode-tab ${authMode === 'register' ? 'active' : ''}" data-auth-mode="register">Crear cuenta</button>
          </div>

          ${
            authAlert
              ? `<div class="pk-alert pk-alert-red" role="alert" style="margin-bottom:12px;">${esc(authAlert)}</div>`
              : ''
          }

          ${
            authMode === 'login'
              ? `
                <form id="loginForm" novalidate>
                  <div class="field">
                    <label for="loginEmail">Correo electrónico</label>
                    <input type="email" id="loginEmail" class="input" placeholder="tucorreo@rutapay.demo" autocomplete="username" required />
                  </div>
                  <div class="field">
                    <label for="loginPass">Contraseña</label>
                    <input type="password" id="loginPass" class="input" placeholder="Ingresa tu contraseña" autocomplete="current-password" required />
                  </div>
                  <button type="submit" class="btn btn-navy">Entrar a RutaPay</button>
                </form>

                <div class="auth-demo-box">
                  <div class="auth-demo-title">Cuentas de prueba · Simulación local (clave: <span class="mono">demo123</span>)</div>
                  <div class="auth-demo-grid">
                    ${demoAccounts
                      .map(
                        (a) => `
                        <button type="button" class="auth-demo-chip" data-fill-email="${esc(a.email)}">
                          <strong>${esc(a.roleLabel)}</strong>
                          <span>${esc(a.email)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>`
              : `
                <form id="registerForm" novalidate>
                  <div class="field">
                    <label for="regName">Nombre completo</label>
                    <input type="text" id="regName" class="input" placeholder="Ej: Mariana Pérez" required />
                  </div>
                  <div class="field">
                    <label for="regEmail">Correo electrónico</label>
                    <input type="email" id="regEmail" class="input" placeholder="tu@correo.com" required />
                  </div>
                  <div class="field">
                    <label for="regRole">Rol (solo entorno de prueba)</label>
                    <select id="regRole" class="input">
                      <option value="client">Cliente (Taxi + Estacionamientos)</option>
                      <option value="driver">Conductor (Taxi + Estacionamientos)</option>
                      <option value="ally">Aliado de Estacionamiento</option>
                      <option value="admin">Administrador (Acceso completo demo)</option>
                    </select>
                  </div>
                  <div class="pk-interval-grid">
                    <div class="field">
                      <label for="regPass">Contraseña</label>
                      <input type="password" id="regPass" class="input" placeholder="Mín. 6 caracteres" required />
                    </div>
                    <div class="field">
                      <label for="regPass2">Confirmar</label>
                      <input type="password" id="regPass2" class="input" placeholder="Repetir clave" required />
                    </div>
                  </div>
                  <button type="submit" class="btn btn-teal">Crear cuenta y continuar</button>
                </form>`
          }

          <p class="auth-disclaimer">
            Entorno de demostración local. Los datos, sesiones y pagos son simulados y no sustituyen un backend financiero ni de seguridad real.
          </p>
        </div>
      </div>`;
  }

  function renderHub() {
    const root = document.getElementById('stageHub');
    if (!root || !currentUser) return;

    const firstName = String(currentUser.name || '').split(' ')[0] || 'Usuario';
    const lastService = AUTH.getLastService(currentUser.id);
    const taxiSum = window.RUTAPAY_TAXI ? window.RUTAPAY_TAXI.getSummary() : { searchingCount: 0, lockedEscrowCount: 0 };
    const pkSum = window.RUTAPAY_PARKING ? window.RUTAPAY_PARKING.getSummary() : { operationalLots: 0, totalAvailableNow: 0 };

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

    const quickResumeHtml = lastService
      ? `
        <div class="hub-resume" role="region" aria-label="Último servicio utilizado">
          <div>
            <div class="hub-resume-label">Último servicio utilizado</div>
            <div class="hub-resume-title">${lastService === 'taxi' ? '🚕 Taxi RutaPay' : '🅿️ Estacionamientos Aliados'}</div>
          </div>
          <div class="hub-resume-actions">
            <button type="button" class="btn btn-teal btn-sm" style="width:auto;" data-enter-service="${lastService}">Continuar →</button>
          </div>
        </div>`
      : '';

    root.innerHTML = `
      <header class="hub-header">
        <div class="brand-left">
          <div class="brand-logo" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"/>
              <path d="M9 12l2 2 4-4"/>
            </svg>
          </div>
          <div>
            <h1 class="brand-title">RutaPay</h1>
            <p class="hub-role-pill">${esc(AUTH.getRoleLabel(currentUser.role))}</p>
          </div>
        </div>
        <div class="hub-header-actions">
          <button type="button" class="icon-btn" id="btnOpenProfile" aria-label="Perfil y configuración">
            <span>👤</span>
            <span>Perfil</span>
          </button>
        </div>
      </header>

      <main class="hub-viewport">
        <div class="hub-greeting-block">
          <h2 class="hub-greeting">${greeting}, ${esc(firstName)}</h2>
          <p class="hub-subtitle">Elige el servicio que necesitas ahora</p>
        </div>

        ${quickResumeHtml}

        <div class="service-cards-grid" role="list">
          <button type="button" class="service-card service-card-taxi ${lastService === 'taxi' ? 'is-recent' : ''}" data-enter-service="taxi" role="listitem">
            <div class="service-card-top">
              <div class="service-icon service-icon-taxi" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9L18.4 10l-2-4.6C16.1 4.6 15.3 4 14.4 4H9.6c-.9 0-1.7.6-2 1.4L5.6 10l-2.1 1.1C2.7 11.3 2 12.1 2 13v3c0 .6.4 1 1 1h2"/>
                  <circle cx="7" cy="17" r="2"/>
                  <path d="M9 17h6"/>
                  <circle cx="17" cy="17" r="2"/>
                  <path d="M10 4V2h4v2"/>
                </svg>
              </div>
              ${lastService === 'taxi' ? '<span class="badge badge-teal">Reciente</span>' : `<span class="badge badge-blue">${taxiSum.lockedEscrowCount} custodia</span>`}
            </div>
            <h3 class="service-card-title">TAXI</h3>
            <p class="service-card-desc">Solicita y gestiona tus viajes</p>
            <div class="service-card-cta">
              <span>Entrar a Taxi</span>
              <span aria-hidden="true">→</span>
            </div>
          </button>

          <button type="button" class="service-card service-card-parking ${lastService === 'parking' ? 'is-recent' : ''}" data-enter-service="parking" role="listitem">
            <div class="service-card-top">
              <div class="service-icon service-icon-parking" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="4"/>
                  <path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>
                </svg>
              </div>
              ${lastService === 'parking' ? '<span class="badge badge-teal">Reciente</span>' : `<span class="badge badge-teal">${pkSum.operationalLots} aliados</span>`}
            </div>
            <h3 class="service-card-title">ESTACIONAMIENTOS</h3>
            <p class="service-card-desc">Encuentra y reserva tu puesto</p>
            <div class="service-card-cta">
              <span>Entrar a Estacionamientos</span>
              <span aria-hidden="true">→</span>
            </div>
          </button>
        </div>

        <div class="hub-footer-links">
          <button type="button" class="hub-link-btn" id="btnOpenHelp">❓ Ayuda y políticas</button>
          <button type="button" class="hub-link-btn" id="btnHubLogout">↩ Cerrar sesión</button>
        </div>
      </main>`;
  }

  function ensureValidSessionOrRedirect() {
    const check = AUTH.validateSession();
    if (check.status !== 'valid') {
      currentUser = null;
      authAlert = check.message || '';
      authMode = 'login';
      renderAuthScreen();
      showStage('auth');
      return false;
    }
    currentUser = check.user;
    return true;
  }

  function enterService(service) {
    if (!ensureValidSessionOrRedirect()) return;
    if (service !== 'taxi' && service !== 'parking') return;

    AUTH.setLastService(currentUser.id, service);
    if (service === 'taxi') {
      if (window.RUTAPAY_TAXI) {
        window.RUTAPAY_TAXI.syncRoleForUser();
        window.RUTAPAY_TAXI.refresh();
      }
      showStage('taxi');
    } else {
      if (window.RUTAPAY_PARKING) {
        window.RUTAPAY_PARKING.refresh();
      }
      showStage('parking');
    }
  }

  function requestBackToHub() {
    let warning = { hasWarning: false, reason: '' };
    if (currentStage === 'taxi' && window.RUTAPAY_TAXI) {
      warning = window.RUTAPAY_TAXI.hasInProgressDraft();
    } else if (currentStage === 'parking' && window.RUTAPAY_PARKING) {
      warning = window.RUTAPAY_PARKING.hasInProgressDraft();
    }

    const goHub = () => {
      if (!ensureValidSessionOrRedirect()) return;
      renderHub();
      showStage('hub');
    };

    if (warning.hasWarning) {
      openShellSheet(`
        <h3 style="margin:0 0 6px;font-size:16px;">¿Volver a Servicios?</h3>
        <p style="margin:0 0 14px;font-size:13px;color:var(--text-secondary);">${esc(warning.reason)}</p>
        <div class="btn-row">
          <button type="button" class="btn btn-outline btn-sm" id="btnCancelShellSheet">Seguir aquí</button>
          <button type="button" class="btn btn-navy btn-sm" id="btnConfirmGoHub">Ir a Servicios</button>
        </div>`);
      return;
    }
    goHub();
  }

  function openProfileSheet() {
    if (!ensureValidSessionOrRedirect()) return;
    const last = AUTH.getLastService(currentUser.id);
    openShellSheet(`
      <h3 style="margin:0 0 4px;font-size:17px;">Perfil y configuración</h3>
      <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-secondary);">${esc(currentUser.name)} · ${esc(currentUser.email)}</p>
      <div class="pk-receipt" style="margin-bottom:12px;">
        <div class="kv-row"><span>Rol actual</span><strong>${esc(AUTH.getRoleLabel(currentUser.role))}</strong></div>
        <div class="kv-row"><span>Último servicio</span><strong>${last === 'taxi' ? 'Taxi' : last === 'parking' ? 'Estacionamientos' : 'Ninguno'}</strong></div>
        <div class="kv-row"><span>Entorno</span><span class="badge badge-amber">Simulación local</span></div>
      </div>
      <div style="display:grid;gap:8px;">
        <button type="button" class="btn btn-outline btn-sm" id="btnClearLastService">Olvidar último servicio</button>
        <button type="button" class="btn btn-outline btn-sm" id="btnSimulateExpire">Probar sesión vencida</button>
        <button type="button" class="btn btn-soft-red btn-sm" id="btnSheetLogout">Cerrar sesión</button>
        <button type="button" class="btn btn-navy btn-sm" id="btnCancelShellSheet">Cerrar</button>
      </div>`);
  }

  function openHelpSheet() {
    openShellSheet(`
      <h3 style="margin:0 0 8px;font-size:17px;">Ayuda y alcance del prototipo</h3>
      <div style="font-size:12.5px;color:var(--text-secondary);display:grid;gap:8px;margin-bottom:14px;">
        <p style="margin:0;"><strong>Servicio de Taxi:</strong> Conserva íntegramente el flujo original en Bolívares con custodia simulada en USDT (Cliente, Conductor y Admin).</p>
        <p style="margin:0;"><strong>Estacionamientos Aliados:</strong> Permite buscar aliados operativos, ver puestos individuales por intervalo horario, prevenir dobles reservas, aplicar suscripciones configurables y probar pagos simulados.</p>
        <p style="margin:0;"><strong>Importante:</strong> Todos los pagos, sesiones y permisos se ejecutan localmente en el navegador. No existen cobros reales ni sincronización entre dispositivos.</p>
      </div>
      <button type="button" class="btn btn-navy btn-sm" id="btnCancelShellSheet">Entendido</button>`);
  }

  function performLogout(customMsg = 'Sesión cerrada.') {
    AUTH.logout();
    currentUser = null;
    closeShellSheet();
    authMode = 'login';
    authAlert = '';
    renderAuthScreen();
    showStage('auth');
    showToast(customMsg, 'amber');
  }

  // ================= GLOBAL EVENTS =================
  document.addEventListener('click', (e) => {
    const t = e.target;

    const authTab = t.closest('[data-auth-mode]');
    if (authTab) {
      authMode = authTab.dataset.authMode;
      authAlert = '';
      renderAuthScreen();
      return;
    }

    const demoChip = t.closest('[data-fill-email]');
    if (demoChip) {
      const emailEl = document.getElementById('loginEmail');
      const passEl = document.getElementById('loginPass');
      if (emailEl) emailEl.value = demoChip.dataset.fillEmail;
      if (passEl) passEl.value = 'demo123';
      return;
    }

    const enterBtn = t.closest('[data-enter-service]');
    if (enterBtn) {
      enterService(enterBtn.dataset.enterService);
      return;
    }

    if (t.closest('[data-back-hub]')) {
      requestBackToHub();
      return;
    }

    if (t.closest('[data-switch-service]')) {
      const targetService = t.closest('[data-switch-service]').dataset.switchService;
      if (targetService === 'taxi' || targetService === 'parking') {
        enterService(targetService);
      }
      return;
    }

    if (t.closest('#btnOpenProfile, [data-open-profile]')) {
      openProfileSheet();
      return;
    }
    if (t.closest('#btnOpenHelp')) {
      openHelpSheet();
      return;
    }
    if (t.closest('#btnHubLogout') || t.id === 'btnSheetLogout') {
      performLogout();
      return;
    }
    if (t.id === 'btnClearLastService' && currentUser) {
      AUTH.clearLastService(currentUser.id);
      closeShellSheet();
      if (currentStage === 'hub') renderHub();
      showToast('Preferencia de último servicio borrada.', 'green');
      return;
    }
    if (t.id === 'btnSimulateExpire') {
      AUTH.expireSessionNow();
      closeShellSheet();
      ensureValidSessionOrRedirect();
      showToast('Sesión expirada simulada.', 'amber');
      return;
    }
    if (t.id === 'btnCancelShellSheet') {
      closeShellSheet();
      return;
    }
    if (t.id === 'btnConfirmGoHub') {
      closeShellSheet();
      if (ensureValidSessionOrRedirect()) {
        renderHub();
        showStage('hub');
      }
      return;
    }
    if (t.id === 'sheetBackdrop' && !window.RUTAPAY_TAXI_SHEET_ACTIVE) {
      closeShellSheet();
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target.id === 'loginForm') {
      e.preventDefault();
      const email = document.getElementById('loginEmail')?.value || '';
      const pass = document.getElementById('loginPass')?.value || '';
      const res = AUTH.login(email, pass);
      if (!res.ok) {
        authAlert = res.error;
        renderAuthScreen();
        return;
      }
      currentUser = res.user;
      authAlert = '';
      if (window.RUTAPAY_TAXI) window.RUTAPAY_TAXI.syncRoleForUser();
      renderHub();
      showStage('hub');
      showToast(`Bienvenido, ${currentUser.name.split(' ')[0]}.`, 'green');
    } else if (e.target.id === 'registerForm') {
      e.preventDefault();
      const res = AUTH.register({
        name: document.getElementById('regName')?.value || '',
        email: document.getElementById('regEmail')?.value || '',
        password: document.getElementById('regPass')?.value || '',
        confirmPassword: document.getElementById('regPass2')?.value || '',
        role: document.getElementById('regRole')?.value || 'client'
      });
      if (!res.ok) {
        authAlert = res.error;
        renderAuthScreen();
        return;
      }
      currentUser = res.user;
      authAlert = '';
      if (window.RUTAPAY_TAXI) window.RUTAPAY_TAXI.syncRoleForUser();
      renderHub();
      showStage('hub');
      showToast('Cuenta creada correctamente (simulación local).', 'green');
    }
  });

  // Boot: Stage A validation with explicit loading state
  function boot() {
    showStage('splash');
    setTimeout(() => {
      if (ensureValidSessionOrRedirect()) {
        if (window.RUTAPAY_TAXI) window.RUTAPAY_TAXI.syncRoleForUser();
        renderHub();
        showStage('hub');
      }
    }, 320);
  }

  window.RUTAPAY_SHELL = {
    enterService,
    requestBackToHub,
    boot
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
