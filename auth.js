window.RUTAPAY_AUTH = (function () {
  const USERS_KEY = 'rutapay_auth_users_v1';
  const SESSION_KEY = 'rutapay_auth_session_v1';
  const PREFS_KEY = 'rutapay_service_prefs_v1';
  const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

  // Simple deterministic obfuscation for local prototype ONLY.
  // NOT real cryptographic security or a substitute for server-side authentication.
  function demoEncode(str) {
    const input = 'rp_demo::' + String(str || '');
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'demo_' + (hash >>> 0).toString(16).padStart(8, '0');
  }

  function createSeedUsers() {
    return [
      {
        id: 'USR-CLIENT-01',
        name: 'Sofía Herrera',
        email: 'cliente@rutapay.demo',
        passwordHash: demoEncode('demo123'),
        role: 'client',
        allyId: null,
        isDemo: true,
        createdAt: '2026-01-15T09:00:00.000Z'
      },
      {
        id: 'USR-DRIVER-01',
        name: 'Carlos Mendoza',
        email: 'conductor@rutapay.demo',
        passwordHash: demoEncode('demo123'),
        role: 'driver',
        driverId: 'DRV-108',
        allyId: null,
        isDemo: true,
        createdAt: '2026-01-10T09:00:00.000Z'
      },
      {
        id: 'USR-ALLY-01',
        name: 'Parking Centro C.A.',
        email: 'aliado@rutapay.demo',
        passwordHash: demoEncode('demo123'),
        role: 'ally',
        allyId: 'ALLY-01',
        isDemo: true,
        createdAt: '2026-01-12T09:00:00.000Z'
      },
      {
        id: 'USR-ALLY-02',
        name: 'Estacionamientos Este S.A.',
        email: 'aliado2@rutapay.demo',
        passwordHash: demoEncode('demo123'),
        role: 'ally',
        allyId: 'ALLY-02',
        isDemo: true,
        createdAt: '2026-01-13T09:00:00.000Z'
      },
      {
        id: 'USR-ADMIN-01',
        name: 'Valeria Morales',
        email: 'admin@rutapay.demo',
        passwordHash: demoEncode('demo123'),
        role: 'admin',
        allyId: null,
        isDemo: true,
        createdAt: '2026-01-01T09:00:00.000Z'
      }
    ];
  }

  function safeParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function removeStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) {
      // Ignore storage errors
    }
  }

  function getUsers() {
    const parsed = safeParse(readStorage(USERS_KEY), null);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    const seed = createSeedUsers();
    writeStorage(USERS_KEY, seed);
    return seed;
  }

  function sanitizeUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      driverId: u.driverId || null,
      allyId: u.allyId || null,
      isDemo: Boolean(u.isDemo),
      createdAt: u.createdAt
    };
  }

  function getRoleLabel(role) {
    const map = {
      client: 'Cliente',
      driver: 'Conductor',
      ally: 'Aliado Estacionamiento',
      admin: 'Administrador'
    };
    return map[role] || role;
  }

  function createSessionForUser(user) {
    const now = Date.now();
    const session = {
      token: 'rp_sess_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 10),
      userId: user.id,
      email: user.email,
      role: user.role,
      createdAt: new Date(now).toISOString(),
      expiresAt: now + SESSION_TTL_MS,
      simulated: true
    };
    writeStorage(SESSION_KEY, session);
    return session;
  }

  function validateSession() {
    try {
      const session = safeParse(readStorage(SESSION_KEY), null);
      if (!session || !session.token || !session.userId) {
        return { status: 'none', user: null, session: null, message: '' };
      }
      if (typeof session.expiresAt !== 'number' || Date.now() >= session.expiresAt) {
        removeStorage(SESSION_KEY);
        return {
          status: 'expired',
          user: null,
          session: null,
          message: 'Tu sesión expiró. Inicia sesión nuevamente para continuar.'
        };
      }
      const user = getUsers().find((u) => u.id === session.userId);
      if (!user) {
        removeStorage(SESSION_KEY);
        return {
          status: 'expired',
          user: null,
          session: null,
          message: 'No se encontró la cuenta asociada a tu sesión. Vuelve a iniciar sesión.'
        };
      }
      return {
        status: 'valid',
        user: sanitizeUser(user),
        session,
        message: ''
      };
    } catch (err) {
      return {
        status: 'error',
        user: null,
        session: null,
        message: 'No fue posible validar la sesión almacenada localmente.'
      };
    }
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function login(email, password) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (!cleanEmail || !cleanPass) {
      return { ok: false, error: 'Ingresa tu correo electrónico y contraseña.' };
    }
    if (!isValidEmail(cleanEmail)) {
      return { ok: false, error: 'El formato del correo electrónico no es válido.' };
    }

    const user = getUsers().find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || user.passwordHash !== demoEncode(cleanPass)) {
      return { ok: false, error: 'Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.' };
    }

    const session = createSessionForUser(user);
    return { ok: true, user: sanitizeUser(user), session };
  }

  function register({ name, email, password, confirmPassword, role }) {
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const cleanConfirm = String(confirmPassword || '');
    const allowedRoles = ['client', 'driver', 'ally', 'admin'];
    const selectedRole = allowedRoles.includes(role) ? role : 'client';

    if (cleanName.length < 2) {
      return { ok: false, error: 'Ingresa tu nombre completo (mínimo 2 caracteres).' };
    }
    if (!isValidEmail(cleanEmail)) {
      return { ok: false, error: 'Ingresa un correo electrónico válido.' };
    }
    if (cleanPass.length < 6) {
      return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    }
    if (cleanPass !== cleanConfirm) {
      return { ok: false, error: 'Las contraseñas no coinciden.' };
    }

    const users = getUsers();
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'Ya existe una cuenta registrada con este correo.' };
    }

    const idSuffix = Date.now().toString(36).toUpperCase().slice(-5);
    const newUser = {
      id: `USR-${selectedRole.toUpperCase()}-${idSuffix}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash: demoEncode(cleanPass),
      role: selectedRole,
      driverId: selectedRole === 'driver' ? 'DRV-108' : null,
      allyId: selectedRole === 'ally' ? `ALLY-${idSuffix}` : null,
      isDemo: true,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeStorage(USERS_KEY, users);
    const session = createSessionForUser(newUser);
    return { ok: true, user: sanitizeUser(newUser), session };
  }

  function logout() {
    removeStorage(SESSION_KEY);
    return { ok: true };
  }

  function expireSessionNow() {
    const session = safeParse(readStorage(SESSION_KEY), null);
    if (session) {
      session.expiresAt = Date.now() - 1000;
      writeStorage(SESSION_KEY, session);
    }
    return validateSession();
  }

  // Strictly scoped per-user navigation preference. Never stores financial info.
  function readAllPrefs() {
    const parsed = safeParse(readStorage(PREFS_KEY), null);
    return parsed && typeof parsed === 'object' ? parsed : {};
  }

  function getLastService(userId) {
    if (!userId) return null;
    const validation = validateSession();
    if (validation.status !== 'valid' || validation.user.id !== userId) {
      return null;
    }
    const prefs = readAllPrefs();
    const entry = prefs[userId];
    if (!entry) return null;
    if (entry.lastService === 'taxi' || entry.lastService === 'parking') {
      return entry.lastService;
    }
    return null;
  }

  function setLastService(userId, service) {
    if (!userId || (service !== 'taxi' && service !== 'parking')) return false;
    const validation = validateSession();
    if (validation.status !== 'valid' || validation.user.id !== userId) {
      return false;
    }
    const prefs = readAllPrefs();
    prefs[userId] = {
      lastService: service,
      updatedAt: new Date().toISOString()
    };
    return writeStorage(PREFS_KEY, prefs);
  }

  function clearLastService(userId) {
    if (!userId) return;
    const prefs = readAllPrefs();
    if (prefs[userId]) {
      delete prefs[userId];
      writeStorage(PREFS_KEY, prefs);
    }
  }

  function getAllowedTaxiRoles(user) {
    if (!user) return [];
    if (user.role === 'admin') return ['client', 'driver', 'admin'];
    if (user.role === 'driver') return ['driver'];
    return ['client'];
  }

  function canAccessTaxiRole(user, taxiRole) {
    return getAllowedTaxiRoles(user).includes(taxiRole);
  }

  function canManageParking(user) {
    return Boolean(user && (user.role === 'ally' || user.role === 'admin'));
  }

  function isAdmin(user) {
    return Boolean(user && user.role === 'admin');
  }

  function getDemoAccounts() {
    return [
      { email: 'cliente@rutapay.demo', role: 'client', roleLabel: 'Cliente', note: 'Taxi Cliente + Estacionamientos' },
      { email: 'conductor@rutapay.demo', role: 'driver', roleLabel: 'Conductor', note: 'Taxi Conductor + Estacionamientos' },
      { email: 'aliado@rutapay.demo', role: 'ally', roleLabel: 'Aliado', note: 'Gestión estacionamientos ALLY-01' },
      { email: 'admin@rutapay.demo', role: 'admin', roleLabel: 'Admin', note: 'Acceso completo multi-rol' }
    ];
  }

  return {
    USERS_KEY,
    SESSION_KEY,
    PREFS_KEY,
    validateSession,
    login,
    register,
    logout,
    expireSessionNow,
    getLastService,
    setLastService,
    clearLastService,
    getAllowedTaxiRoles,
    canAccessTaxiRole,
    canManageParking,
    isAdmin,
    getRoleLabel,
    getDemoAccounts
  };
})();
