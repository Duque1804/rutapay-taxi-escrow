const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');

function createMockEnv() {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
  const noop = () => {};
  const makeEl = () => ({
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    dataset: {},
    style: {},
    classList: { toggle: noop, add: noop, remove: noop, contains: () => false },
    appendChild: noop,
    remove: noop,
    closest: () => null,
    focus: noop,
    setSelectionRange: noop
  });
  const doc = {
    readyState: 'complete',
    getElementById: () => makeEl(),
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    createElement: () => makeEl(),
    addEventListener: noop
  };
  const win = {
    localStorage: mockStorage,
    document: doc,
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    setTimeout: (fn) => 0,
    navigator: {}
  };
  win.window = win;
  const ctx = vm.createContext(win);
  for (const file of ['data.js', 'auth.js', 'app.js', 'parking-data.js', 'parking.js']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    vm.runInContext(src, ctx, { filename: file });
  }
  return { win, store };
}

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err: err.message });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

const { win } = createMockEnv();
const AUTH = win.RUTAPAY_AUTH;
const TAXI = win.RUTAPAY_TAXI;
const PK_DATA = win.RUTAPAY_PARKING_DATA;
const PK = win.RUTAPAY_PARKING._internal;

// 1. AUTH & SESSION TESTS
test('Sin sesión inicial', () => {
  assert.strictEqual(AUTH.validateSession().status, 'none');
  assert.strictEqual(AUTH.getLastService('USR-CLIENT-01'), null);
});

test('Login con credenciales inválidas falla', () => {
  const r = AUTH.login('cliente@rutapay.demo', 'wrongpass');
  assert.strictEqual(r.ok, false);
  assert.ok(r.error.length > 0);
});

test('Login válido de cliente y sin historial de servicio', () => {
  const r = AUTH.login('cliente@rutapay.demo', 'demo123');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.user.role, 'client');
  assert.strictEqual(AUTH.getLastService(r.user.id), null);
});

test('Guardar preferencia Taxi para cliente y aislar al cambiar usuario', () => {
  const client = AUTH.validateSession().user;
  assert.strictEqual(AUTH.setLastService(client.id, 'taxi'), true);
  assert.strictEqual(AUTH.getLastService(client.id), 'taxi');

  AUTH.logout();
  assert.strictEqual(AUTH.validateSession().status, 'none');
  assert.strictEqual(AUTH.getLastService(client.id), null);

  const allyLogin = AUTH.login('aliado@rutapay.demo', 'demo123');
  assert.strictEqual(allyLogin.ok, true);
  assert.strictEqual(AUTH.getLastService(allyLogin.user.id), null);
  assert.strictEqual(AUTH.getLastService(client.id), null);
  assert.strictEqual(AUTH.setLastService(allyLogin.user.id, 'parking'), true);
  assert.strictEqual(AUTH.getLastService(allyLogin.user.id), 'parking');
});

test('Sesión vencida es detectada y limpiada', () => {
  const exp = AUTH.expireSessionNow();
  assert.strictEqual(exp.status, 'expired');
  assert.strictEqual(AUTH.validateSession().status, 'none');
});

test('Registro nuevo con validación y duplicado rechazado', () => {
  const bad = AUTH.register({ name: 'A', email: 'bad', password: '123', confirmPassword: '456', role: 'client' });
  assert.strictEqual(bad.ok, false);

  const ok = AUTH.register({ name: 'María Tester', email: 'maria@test.demo', password: 'password1', confirmPassword: 'password1', role: 'client' });
  assert.strictEqual(ok.ok, true);

  const dup = AUTH.register({ name: 'Otra', email: 'maria@test.demo', password: 'password1', confirmPassword: 'password1', role: 'client' });
  assert.strictEqual(dup.ok, false);
});

// 2. TAXI ORIGINAL PRESERVATION TESTS
test('Taxi conserva cotización, comisiones y viajes iniciales', () => {
  const q = TAXI._internal.calculateQuote('altamira', 'las_mercedes', 'standard');
  assert.ok(q.distanceKm >= 2.4);
  assert.ok(q.amountUsdt > 0);
  assert.ok(Math.abs(q.amountBs - Math.round(q.amountUsdt * 52.40 * 100) / 100) < 0.02);
  assert.strictEqual(TAXI.getSummary().totalRides, 7);
});

test('Permisos de roles en Taxi', () => {
  assert.deepStrictEqual(Array.from(AUTH.getAllowedTaxiRoles({ role: 'client' })), ['client']);
  assert.deepStrictEqual(Array.from(AUTH.getAllowedTaxiRoles({ role: 'driver' })), ['driver']);
  assert.deepStrictEqual(Array.from(AUTH.getAllowedTaxiRoles({ role: 'admin' })), ['client', 'driver', 'admin']);
});

// 3. PARKING ALLIES MODULE TESTS
const clientUser = { id: 'USR-CLIENT-01', name: 'Sofía Herrera', role: 'client', allyId: null };
const ally1User = { id: 'USR-ALLY-01', name: 'Parking Centro C.A.', role: 'ally', allyId: 'ALLY-01' };
const ally2User = { id: 'USR-ALLY-02', name: 'Estacionamientos Este S.A.', role: 'ally', allyId: 'ALLY-02' };
const adminUser = { id: 'USR-ADMIN-01', name: 'Valeria Morales', role: 'admin', allyId: null };

test('Solo estacionamientos aprobados y operativos son reservables', () => {
  const s = PK.getState();
  assert.strictEqual(PK.isLotReservable(s.lots.find((l) => l.id === 'PK-001')), true);
  assert.strictEqual(PK.isLotReservable(s.lots.find((l) => l.id === 'PK-004')), false); // pending
  assert.strictEqual(PK.isLotReservable(s.lots.find((l) => l.id === 'PK-005')), false); // suspended
});

test('Diferencia puesto ocupado físicamente ahora vs disponibilidad futura', () => {
  const lot = PK.getState().lots.find((l) => l.id === 'PK-001');
  const spotA03 = lot.spots.find((s) => s.id === 'PK-001-A03'); // occupied now
  const av = PK.getSpotAvailability(lot, spotA03, PK_DATA.createRelativeIso(2, 10, 0), PK_DATA.createRelativeIso(2, 12, 0));
  assert.strictEqual(av.physicalStatus, 'occupied');
  assert.strictEqual(av.reservable, true);
});

test('Puesto fuera de servicio no es reservable', () => {
  const lot = PK.getState().lots.find((l) => l.id === 'PK-001');
  const spotB03 = lot.spots.find((s) => s.id === 'PK-001-B03');
  const av = PK.getSpotAvailability(lot, spotB03, PK_DATA.createRelativeIso(2, 10, 0), PK_DATA.createRelativeIso(2, 12, 0));
  assert.strictEqual(av.reservable, false);
  assert.strictEqual(av.intervalStatus, 'out_of_service');
});

test('Bloqueo de mantenimiento impide reserva solapada', () => {
  const lot = PK.getState().lots.find((l) => l.id === 'PK-001');
  const spotA02 = lot.spots.find((s) => s.id === 'PK-001-A02'); // blocked tomorrow 08:00-12:00
  const av = PK.getSpotAvailability(lot, spotA02, PK_DATA.createRelativeIso(1, 10, 0), PK_DATA.createRelativeIso(1, 13, 0));
  assert.strictEqual(av.reservable, false);
  assert.strictEqual(av.intervalStatus, 'blocked');
});

test('Reserva solapada en el mismo puesto es rechazada en la lógica de datos', () => {
  const attempt = PK.createReservation({
    lotId: 'PK-001',
    spotId: 'PK-001-A01', // RES-8001 tomorrow 09:00-13:00
    start: PK_DATA.createRelativeIso(1, 11, 0),
    end: PK_DATA.createRelativeIso(1, 15, 0),
    vehiclePlate: 'ZZ111AA',
    vehicleType: 'sedan',
    paymentOutcome: 'approved',
    user: clientUser
  });
  assert.strictEqual(attempt.ok, false);
});

test('Cierre de horario (fuera de ventana) es rechazado', () => {
  const lot = PK.getState().lots.find((l) => l.id === 'PK-001'); // 06:00-23:00
  const res = PK.isWithinOperatingHours(lot, PK_DATA.createRelativeIso(2, 22, 0), PK_DATA.createRelativeIso(2, 23, 30));
  assert.strictEqual(res.ok, false);
});

test('Pago simulado rechazado NO bloquea el puesto', () => {
  const start = PK_DATA.createRelativeIso(3, 10, 0);
  const end = PK_DATA.createRelativeIso(3, 13, 0);
  const rej = PK.createReservation({
    lotId: 'PK-001', spotId: 'PK-001-A01', start, end,
    vehiclePlate: 'AB123CD', vehicleType: 'sedan', paymentOutcome: 'rejected', user: clientUser
  });
  assert.strictEqual(rej.ok, false);
  assert.strictEqual(rej.paymentRejected, true);

  const ok = PK.createReservation({
    lotId: 'PK-001', spotId: 'PK-001-A01', start, end,
    vehiclePlate: 'AB123CD', vehicleType: 'sedan', paymentOutcome: 'approved', user: clientUser
  });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.reservation.status, 'confirmed');

  // Cancel frees slot
  const cancel = PK.cancelReservation(ok.reservation.id, clientUser);
  assert.strictEqual(cancel.ok, true);
  const lot = PK.getState().lots.find((l) => l.id === 'PK-001');
  const spot = lot.spots.find((s) => s.id === 'PK-001-A01');
  assert.strictEqual(PK.getSpotAvailability(lot, spot, start, end).reservable, true);
});

test('Tope tarifa diaria y suscripción vencida vs activa con aliados específicos', () => {
  const lot1 = PK.getState().lots.find((l) => l.id === 'PK-001'); // ALLY-01, $2.50/h, $12 cap
  const lot2 = PK.getState().lots.find((l) => l.id === 'PK-002'); // ALLY-02, $3.00/h, $15 cap
  const start = PK_DATA.createRelativeIso(4, 8, 0);
  const end = PK_DATA.createRelativeIso(4, 16, 0); // 8h -> 8*2.5=20 capped to $12

  // Client starts with expired PLAN-URBANO -> NO discount
  const pExpired = PK.calculateParkingPrice(lot1, start, end, clientUser.id);
  assert.strictEqual(pExpired.baseAmountUsd, 12);
  assert.strictEqual(pExpired.discountUsd, 0);

  // Activate PLAN-EJECUTIVO (6h included + 15% off ONLY ALLY-01)
  const sub = PK.subscribeToPlan('PLAN-EJECUTIVO', clientUser, 'approved');
  assert.strictEqual(sub.ok, true);

  const pAlly1 = PK.calculateParkingPrice(lot1, start, end, clientUser.id);
  assert.ok(pAlly1.includedBenefitUsd > 0);
  assert.ok(pAlly1.finalAmountUsd < pAlly1.baseAmountUsd);

  const pAlly2 = PK.calculateParkingPrice(lot2, start, end, clientUser.id);
  assert.strictEqual(pAlly2.includedBenefitUsd, 0);
  assert.strictEqual(pAlly2.discountUsd, 0);
});

test('Permisos de aliado y administrador', () => {
  // ALLY-01 cannot modify ALLY-02 lot
  const denied = PK.updateSpotStatus('PK-002', 'PK-002-C01', 'out_of_service', ally1User);
  assert.strictEqual(denied.ok, false);

  // ALLY-02 can modify own lot
  const allowed = PK.updateSpotStatus('PK-002', 'PK-002-C02', 'occupied', ally2User);
  assert.strictEqual(allowed.ok, true);

  // Client cannot approve lots
  const approveDenied = PK.updateLotApproval('PK-004', { approvalStatus: 'approved', operationalStatus: 'active' }, clientUser);
  assert.strictEqual(approveDenied.ok, false);

  // Admin can approve pending lot
  const approveOk = PK.updateLotApproval('PK-004', { approvalStatus: 'approved', operationalStatus: 'active' }, adminUser);
  assert.strictEqual(approveOk.ok, true);
  assert.strictEqual(PK.isLotReservable(PK.getState().lots.find((l) => l.id === 'PK-004')), true);
});

const failed = results.filter((r) => !r.ok);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
if (failed.length > 0) process.exit(1);
