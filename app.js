(function () {
  const { ZONES, TIERS, PLATFORM_ACCOUNTS, BANKS, createInitialState } = window.RUTAPAY_DATA;
  const STORAGE_KEY = 'rutapay_escrow_state_v1';

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.rides) && parsed.driver) {
          return parsed;
        }
      }
    } catch (_) {
      // Ignore storage errors and fall back to fresh mock data
    }
    return createInitialState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore quota/private-mode storage errors
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function fmtBs(n) {
    return `${round2(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`;
  }

  function fmtUsdt(n) {
    return `${round2(n).toFixed(2)} USDT`;
  }

  function getZone(id) {
    return ZONES.find((z) => z.id === id) || ZONES[0];
  }

  function calculateQuote(originId, destinationId, tierId) {
    const o = getZone(originId);
    const d = getZone(destinationId);
    const tier = TIERS[tierId] || TIERS.standard;
    const dx = o.x - d.x;
    const dy = o.y - d.y;
    // Scale SVG coordinate distance into realistic Caracas km
    const rawDist = Math.sqrt(dx * dx + dy * dy);
    const distanceKm = Math.max(2.4, round2(rawDist * 0.115));
    const durationMin = Math.max(8, Math.round(distanceKm * 1.85 + 4));
    const amountUsdt = round2(tier.baseUsdt + distanceKm * tier.perKmUsdt);
    const amountBs = round2(amountUsdt * state.exchangeRateBs);
    const commissionUsdt = round2(amountUsdt * (state.commissionPct / 100));
    const driverNetUsdt = round2(amountUsdt - commissionUsdt);

    return {
      origin: o,
      destination: d,
      tier,
      distanceKm,
      durationMin,
      amountUsdt,
      amountBs,
      commissionPct: state.commissionPct,
      commissionUsdt,
      driverNetUsdt
    };
  }

  function getActiveDriverRide() {
    return state.rides.find(
      (r) =>
        r.driverId === state.driver.id &&
        (r.rideStatus === 'assigned' || r.rideStatus === 'in_progress')
    ) || null;
  }

  function getEscrowBadge(ride) {
    if (ride.escrowStatus === 'released') {
      return '<span class="badge badge-green">● USDT Liberado</span>';
    }
    if (ride.escrowStatus === 'refunded') {
      return '<span class="badge badge-red">● Anulado / Reembolsado</span>';
    }
    if (ride.rideStatus === 'cancel_requested') {
      return '<span class="badge badge-red">● Cancelación en Revisión</span>';
    }
    if (ride.rideStatus === 'completed') {
      return '<span class="badge badge-amber">● En Custodia · Por Liberar</span>';
    }
    return '<span class="badge badge-amber">● Pre-orden en Custodia</span>';
  }

  function getRideStatusLabel(status) {
    const map = {
      searching: 'Buscando Conductor',
      assigned: 'Conductor Asignado',
      in_progress: 'En Curso',
      completed: 'Finalizado',
      cancel_requested: 'Cancelación Solicitada',
      cancelled: 'Cancelado'
    };
    return map[status] || status;
  }

  function showToast(message, variant = 'green') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }

  function openSheet(html) {
    const backdrop = document.getElementById('sheetBackdrop');
    const body = document.getElementById('sheetBody');
    body.innerHTML = html;
    backdrop.classList.remove('hidden');
  }

  function closeSheet() {
    document.getElementById('sheetBackdrop').classList.add('hidden');
  }

  function renderRouteSvg(origin, destination, showCarProgress = null) {
    const mx = (origin.x + destination.x) / 2;
    const my = Math.min(origin.y, destination.y) - 18;
    const carPoint =
      showCarProgress !== null
        ? {
            x: (1 - showCarProgress) * (1 - showCarProgress) * origin.x +
               2 * (1 - showCarProgress) * showCarProgress * mx +
               showCarProgress * showCarProgress * destination.x,
            y: (1 - showCarProgress) * (1 - showCarProgress) * origin.y +
               2 * (1 - showCarProgress) * showCarProgress * my +
               showCarProgress * showCarProgress * destination.y
          }
        : null;

    return `
      <svg class="map-svg" viewBox="0 0 340 128" xmlns="http://www.w3.org/2000/svg" aria-label="Mapa de ruta">
        <defs>
          <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>
          </pattern>
        </defs>
        <rect width="340" height="128" rx="10" fill="#0f172a"/>
        <rect width="340" height="128" rx="10" fill="url(#grid)"/>
        <path d="M 15 95 Q 150 65 325 85" stroke="rgba(148,163,184,0.18)" stroke-width="3" fill="none"/>
        <path d="M 45 25 Q 190 45 305 112" stroke="rgba(148,163,184,0.15)" stroke-width="2" fill="none"/>
        <path d="M ${origin.x} ${origin.y} Q ${mx} ${my} ${destination.x} ${destination.y}"
              stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 4" fill="none" stroke-linecap="round"/>
        <circle cx="${origin.x}" cy="${origin.y}" r="8" fill="rgba(59,130,246,0.28)"/>
        <circle cx="${origin.x}" cy="${origin.y}" r="4.5" fill="#3b82f6" stroke="#fff" stroke-width="1.5"/>
        <circle cx="${destination.x}" cy="${destination.y}" r="8" fill="rgba(16,185,129,0.28)"/>
        <circle cx="${destination.x}" cy="${destination.y}" r="4.5" fill="#10b981" stroke="#fff" stroke-width="1.5"/>
        ${
          carPoint
            ? `<g transform="translate(${carPoint.x}, ${carPoint.y})">
                 <circle r="9" fill="rgba(245,158,11,0.3)"/>
                 <circle r="5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.5"/>
               </g>`
            : ''
        }
        <text x="${Math.min(240, Math.max(10, origin.x - 12))}" y="${Math.max(14, origin.y - 10)}" fill="#93c5fd" font-size="9" font-weight="700" font-family="Inter, sans-serif">ORIGEN</text>
        <text x="${Math.min(240, Math.max(10, destination.x - 14))}" y="${Math.min(122, destination.y + 16)}" fill="#6ee7b7" font-size="9" font-weight="700" font-family="Inter, sans-serif">DESTINO</text>
      </svg>
    `;
  }

  // ================= CORE BUSINESS ACTIONS =================
  function createRideAndLockEscrow() {
    const draft = state.quoteDraft;
    if (draft.originId === draft.destinationId) {
      showToast('El origen y el destino deben ser distintos.', 'red');
      return;
    }
    const ref = draft.reference.trim();
    if (ref.length < 4) {
      showToast('Ingresa el número de referencia del pago en Bs (mín. 4 caracteres).', 'amber');
      return;
    }

    const q = calculateQuote(draft.originId, draft.destinationId, draft.tierId);
    const num = Math.floor(2050 + Math.random() * 7900);
    const ride = {
      id: `VJ-${num}`,
      escrowId: `ESC-${num + 7000}`,
      clientName: 'Tú (Pasajero)',
      originId: q.origin.id,
      originName: q.origin.name,
      destinationId: q.destination.id,
      destinationName: q.destination.name,
      distanceKm: q.distanceKm,
      durationMin: q.durationMin,
      tierId: q.tier.id,
      amountBs: q.amountBs,
      amountUsdt: q.amountUsdt,
      commissionPct: q.commissionPct,
      commissionUsdt: q.commissionUsdt,
      driverNetUsdt: q.driverNetUsdt,
      paymentMethod: draft.paymentMethod === 'pago_movil' ? 'Pago Móvil' : 'Transferencia',
      paymentBank: draft.senderBank,
      paymentRef: ref.toUpperCase(),
      rideStatus: 'searching',
      escrowStatus: 'locked',
      driverId: null,
      driverName: null,
      createdAt: 'Ahora mismo',
      refundPolicyNote: ''
    };

    state.rides.unshift(ride);
    state.activeClientRideId = ride.id;
    state.quoteDraft.reference = '';
    state.subtabs.client = 'monitor';
    saveState();
    renderAll();
    showToast(`Pago confirmado (${fmtBs(ride.amountBs)}). Pre-orden ${ride.escrowId} retenida en custodia.`, 'amber');
  }

  function acceptRideAsDriver(rideId) {
    const existingActive = getActiveDriverRide();
    if (existingActive) {
      showToast(`Ya tienes el viaje ${existingActive.id} activo. Complétalo o cancélalo primero.`, 'amber');
      state.subtabs.driver = 'navigation';
      renderAll();
      return;
    }
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.rideStatus !== 'searching') return;

    ride.rideStatus = 'assigned';
    ride.driverId = state.driver.id;
    ride.driverName = state.driver.name;
    state.subtabs.driver = 'navigation';
    saveState();
    renderAll();
    showToast(`Solicitud ${ride.id} aceptada. Pre-orden ${ride.escrowId} asignada a tu Wallet.`, 'amber');
  }

  function startRideAsDriver(rideId) {
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.rideStatus !== 'assigned') return;
    ride.rideStatus = 'in_progress';
    saveState();
    renderAll();
    showToast(`Viaje ${ride.id} iniciado. Fondos protegidos en Escrow.`, 'green');
  }

  function releaseEscrowToDriver(rideId, sourceLabel = 'Admin') {
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.escrowStatus !== 'locked') return;

    // Recalculate commission using current platform fee if not yet settled
    ride.commissionPct = state.commissionPct;
    ride.commissionUsdt = round2(ride.amountUsdt * (state.commissionPct / 100));
    ride.driverNetUsdt = round2(ride.amountUsdt - ride.commissionUsdt);
    if (!ride.driverId) {
      ride.driverId = state.driver.id;
      ride.driverName = state.driver.name;
    }
    ride.rideStatus = 'completed';
    ride.escrowStatus = 'released';

    state.driver.walletBalanceUsdt = round2(state.driver.walletBalanceUsdt + ride.driverNetUsdt);
    saveState();
    renderAll();
    showToast(
      `[${sourceLabel}] Liberados ${fmtUsdt(ride.driverNetUsdt)} a la Wallet del conductor (Comisión ${ride.commissionPct}%: ${fmtUsdt(ride.commissionUsdt)}).`,
      'green'
    );
  }

  function completeRideAsDriver(rideId) {
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.rideStatus !== 'in_progress') return;

    if (state.autoReleaseOnComplete) {
      releaseEscrowToDriver(ride.id, 'Cierre Automático');
      state.subtabs.driver = 'wallet';
      renderAll();
    } else {
      ride.rideStatus = 'completed';
      saveState();
      renderAll();
      showToast(`Viaje ${ride.id} marcado como finalizado. Pendiente de liberación en Admin.`, 'amber');
    }
  }

  function requestCancellation(rideId, actor) {
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.escrowStatus !== 'locked') return;

    if (ride.rideStatus === 'searching') {
      // Unassigned rides unlock immediately with 100% refund
      ride.rideStatus = 'cancelled';
      ride.escrowStatus = 'refunded';
      ride.refundPolicyNote = `Reembolso 100% en Bs (${fmtBs(ride.amountBs)}) por cancelación antes de asignación`;
      saveState();
      renderAll();
      showToast(`Viaje ${ride.id} cancelado. Pre-orden ${ride.escrowId} desbloqueada y reembolsada.`, 'red');
      return;
    }

    ride.rideStatus = 'cancel_requested';
    ride.refundPolicyNote =
      actor === 'driver'
        ? 'Conductor solicitó cancelación · Pendiente de ejecución en Admin'
        : 'Cliente solicitó cancelación · Pendiente de reembolso en Admin';
    saveState();
    renderAll();
    showToast(`Solicitud de cancelación enviada al Motor de Reembolsos (Admin).`, 'amber');
  }

  function executeRefund(rideId, refundPct = 100) {
    const ride = state.rides.find((r) => r.id === rideId);
    if (!ride || ride.escrowStatus !== 'locked') return;
    const refundedBs = round2(ride.amountBs * (refundPct / 100));
    ride.rideStatus = 'cancelled';
    ride.escrowStatus = 'refunded';
    ride.refundPolicyNote = `Reembolso ${refundPct}% ejecutado (${fmtBs(refundedBs)}) · Pre-orden desbloqueada`;
    saveState();
    renderAll();
    showToast(`Pre-orden ${ride.escrowId} anulada. Reembolso de ${fmtBs(refundedBs)} procesado.`, 'red');
  }

  // ================= VIEW RENDERERS =================
  function renderHeaderAndBadges() {
    document.getElementById('headerRateLabel').textContent =
      `1 USDT = ${state.exchangeRateBs.toFixed(2)} Bs · Fee ${state.commissionPct}%`;

    document.querySelectorAll('.role-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === state.activeRole);
    });
    document.querySelectorAll('.role-view').forEach((sec) => {
      const role = sec.id.replace('view', '').toLowerCase();
      sec.classList.toggle('active', role === state.activeRole);
    });

    const clientActive = state.rides.find(
      (r) =>
        r.id === state.activeClientRideId &&
        (r.rideStatus === 'searching' || r.rideStatus === 'assigned' || r.rideStatus === 'in_progress')
    );
    const badgeClient = document.getElementById('badgeClient');
    const clientActiveDot = document.getElementById('clientActiveDot');
    badgeClient.classList.toggle('hidden', !clientActive);
    clientActiveDot.classList.toggle('hidden', !clientActive);
    badgeClient.textContent = clientActive ? '1' : '0';

    const searchingCount = state.rides.filter((r) => r.rideStatus === 'searching').length;
    const activeDriverRide = getActiveDriverRide();
    const driverBadgeTotal = searchingCount + (activeDriverRide ? 1 : 0);
    const badgeDriver = document.getElementById('badgeDriver');
    badgeDriver.textContent = String(driverBadgeTotal);
    badgeDriver.classList.toggle('hidden', driverBadgeTotal === 0);
    document.getElementById('driverReqCount').textContent = String(searchingCount);
    document.getElementById('driverActiveCount').classList.toggle('hidden', !activeDriverRide);

    const lockedCount = state.rides.filter((r) => r.escrowStatus === 'locked').length;
    const badgeAdmin = document.getElementById('badgeAdmin');
    badgeAdmin.textContent = String(lockedCount);
    badgeAdmin.classList.toggle('hidden', lockedCount === 0);
    document.getElementById('adminEscrowCount').textContent = String(lockedCount);
  }

  function syncSubtabs(role) {
    const active = state.subtabs[role];
    document.querySelectorAll(`#${role}Subtabs .subtab`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.subtab === active);
    });
  }

  // ---------- VISTA CLIENTE ----------
  function renderClientView() {
    syncSubtabs('client');
    const container = document.getElementById('clientContent');
    const tab = state.subtabs.client;

    if (tab === 'quote') {
      const d = state.quoteDraft;
      const q = calculateQuote(d.originId, d.destinationId, d.tierId);
      const samePoint = d.originId === d.destinationId;
      const acc = PLATFORM_ACCOUNTS[d.paymentMethod];

      const zoneOptions = (selectedId) =>
        ZONES.map(
          (z) =>
            `<option value="${z.id}" ${z.id === selectedId ? 'selected' : ''}>${esc(z.name)} (${esc(z.area)})</option>`
        ).join('');

      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Cotizador de Viaje</h2>
              <p class="card-subtitle">Pagas en Bolívares · Respaldo automático en USDT</p>
            </div>
            <span class="badge badge-blue">Tasa ${state.exchangeRateBs.toFixed(2)}</span>
          </div>

          <div class="route-picker">
            <div class="route-row">
              <span class="route-pin pin-origin">A</span>
              <select class="input" id="selOrigin" aria-label="Origen">
                ${zoneOptions(d.originId)}
              </select>
            </div>
            <button type="button" class="swap-btn" id="btnSwapRoute" title="Intercambiar origen y destino" aria-label="Intercambiar ruta">⇅</button>
            <div class="route-row">
              <span class="route-pin pin-dest">B</span>
              <select class="input" id="selDestination" aria-label="Destino">
                ${zoneOptions(d.destinationId)}
              </select>
            </div>
          </div>

          ${
            samePoint
              ? `<p class="badge badge-red" style="margin-top:8px;width:100%;justify-content:center;">Selecciona un destino distinto al origen</p>`
              : ''
          }

          <div class="section-label">Tipo de Unidad</div>
          <div class="tier-grid">
            ${Object.values(TIERS)
              .map(
                (t) => `
                <button type="button" class="tier-btn ${d.tierId === t.id ? 'active' : ''}" data-tier="${t.id}">
                  <div class="tier-name"><span>${esc(t.name)}</span><span>${t.id === 'comfort' ? '🚙' : '🚕'}</span></div>
                  <div class="tier-meta">${esc(t.desc)}</div>
                </button>`
              )
              .join('')}
          </div>

          <div class="map-box">
            ${renderRouteSvg(q.origin, q.destination)}
            <div class="map-overlay-pills">
              <span class="map-pill">📍 ${q.distanceKm} km estimados</span>
              <span class="map-pill">⏱ ~${q.durationMin} min</span>
            </div>
          </div>

          <div class="quote-box">
            <div class="quote-amounts">
              <div>
                <div style="font-size:11px;font-weight:700;color:var(--text-muted);">TOTAL A PAGAR EN BS</div>
                <div class="amount-bs">${fmtBs(q.amountBs)}</div>
              </div>
              <div class="amount-usdt">≈ ${fmtUsdt(q.amountUsdt)}</div>
            </div>
            <div class="quote-breakdown">
              <div class="kv-row"><span>Pre-orden retenida en Custodia (Escrow)</span><strong class="mono">${fmtUsdt(q.amountUsdt)}</strong></div>
              <div class="kv-row"><span>Liberación al conductor</span><span>Solo al completar el viaje</span></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Confirmación de Pago en Bs</h2>
              <p class="card-subtitle">Envía el monto exacto y registra la referencia</p>
            </div>
            <span class="badge badge-amber">Escrow 100%</span>
          </div>

          <div class="pay-methods">
            <button type="button" class="pay-method-btn ${d.paymentMethod === 'pago_movil' ? 'active' : ''}" data-pay-method="pago_movil">📱 Pago Móvil</button>
            <button type="button" class="pay-method-btn ${d.paymentMethod === 'transferencia' ? 'active' : ''}" data-pay-method="transferencia">🏦 Transferencia</button>
          </div>

          <div class="platform-account-box">
            <div class="kv-row"><span>Banco destino:</span><strong>${esc(acc.bank)}</strong></div>
            <div class="kv-row"><span>RIF Plataforma:</span><strong class="mono">${esc(acc.rif)}</strong></div>
            ${
              acc.phone
                ? `<div class="kv-row"><span>Teléfono:</span><span><strong class="mono">${esc(acc.phone)}</strong> <button type="button" class="copy-chip" data-copy="${esc(acc.phone)}">Copiar</button></span></div>`
                : `<div class="kv-row"><span>Cuenta:</span><span><strong class="mono" style="font-size:11px;">${esc(acc.account)}</strong> <button type="button" class="copy-chip" data-copy="${esc(acc.account)}">Copiar</button></span></div>`
            }
            <div class="kv-row"><span>Monto exacto:</span><span><strong class="mono">${fmtBs(q.amountBs)}</strong> <button type="button" class="copy-chip" data-copy="${q.amountBs.toFixed(2)}">Copiar</button></span></div>
          </div>

          <div class="field">
            <label for="selSenderBank">Tu banco emisor</label>
            <select class="input" id="selSenderBank">
              ${BANKS.map((b) => `<option value="${esc(b)}" ${b === d.senderBank ? 'selected' : ''}>${esc(b)}</option>`).join('')}
            </select>
          </div>

          <div class="field">
            <div class="kv-row" style="margin-bottom:5px;">
              <label for="inpPayRef" style="margin:0;">Número de Referencia</label>
              <button type="button" class="copy-chip" id="btnAutoRef">Autocompletar ref. demo</button>
            </div>
            <input type="text" class="input mono" id="inpPayRef" placeholder="Ej: PM-948201" value="${esc(d.reference)}" maxlength="18" />
          </div>

          <button type="button" class="btn btn-primary" id="btnConfirmPay" ${samePoint ? 'disabled' : ''}>
            Confirmar Pago en Bs y Crear Pre-Orden USDT
          </button>
        </div>
      `;
      return;
    }

    if (tab === 'monitor') {
      const ride =
        state.rides.find((r) => r.id === state.activeClientRideId) ||
        state.rides.find((r) => r.rideStatus !== 'completed' && r.rideStatus !== 'cancelled') ||
        state.rides[0];

      if (!ride) {
        container.innerHTML = `<div class="empty-state">Aún no tienes viajes activos. Cotiza uno para comenzar.</div>`;
        return;
      }

      const steps = [
        { key: 'searching', label: 'Buscando Conductor' },
        { key: 'assigned', label: 'Conductor Asignado' },
        { key: 'in_progress', label: 'En Curso' },
        { key: 'completed', label: ride.rideStatus === 'cancelled' ? 'Cancelado' : 'Finalizado' }
      ];
      const order = { searching: 0, assigned: 1, in_progress: 2, cancel_requested: 2, completed: 3, cancelled: 3 };
      const curIdx = order[ride.rideStatus] ?? 0;

      const escrowClass =
        ride.escrowStatus === 'released' ? 'released' : ride.escrowStatus === 'refunded' ? 'refunded' : '';
      const carProgress =
        ride.rideStatus === 'assigned' ? 0.15 : ride.rideStatus === 'in_progress' ? 0.58 : ride.rideStatus === 'completed' ? 1 : null;

      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Viaje <span class="mono">${esc(ride.id)}</span></h2>
              <p class="card-subtitle">${esc(ride.createdAt)} · ${esc(ride.paymentMethod)} (${esc(ride.paymentRef)})</p>
            </div>
            ${getEscrowBadge(ride)}
          </div>

          <div class="stepper">
            ${steps
              .map((s, idx) => {
                let cls = '';
                if (ride.rideStatus === 'cancelled' && idx === 3) cls = 'cancelled';
                else if (ride.rideStatus === 'completed' && idx <= 3) cls = 'done';
                else if (idx < curIdx) cls = 'done';
                else if (idx === curIdx) cls = 'active';
                return `
                  <div class="step-item ${cls}">
                    <div class="step-dot">${cls === 'done' ? '✓' : cls === 'cancelled' ? '✕' : idx + 1}</div>
                    <div class="step-label">${esc(s.label)}</div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="map-box">
            ${renderRouteSvg(getZone(ride.originId), getZone(ride.destinationId), carProgress)}
            <div class="map-overlay-pills">
              <span class="map-pill">${esc(ride.originName)} → ${esc(ride.destinationName)}</span>
              <span class="map-pill">${ride.distanceKm} km</span>
            </div>
          </div>

          <div class="escrow-box ${escrowClass}">
            <div class="escrow-title-row">
              <span class="escrow-id">🔐 Pre-orden ${esc(ride.escrowId)}</span>
              <strong class="mono">${fmtUsdt(ride.amountUsdt)}</strong>
            </div>
            <div class="quote-breakdown">
              <div class="kv-row"><span>Pago confirmado en Bs:</span><strong class="mono">${fmtBs(ride.amountBs)}</strong></div>
              <div class="kv-row"><span>Estado del viaje:</span><strong>${esc(getRideStatusLabel(ride.rideStatus))}</strong></div>
              ${
                ride.refundPolicyNote
                  ? `<div style="margin-top:4px;font-weight:600;">${esc(ride.refundPolicyNote)}</div>`
                  : ''
              }
            </div>
          </div>

          ${
            ride.driverName
              ? `
                <div class="list-item" style="background:#f8fafc;margin-bottom:10px;">
                  <div class="kv-row">
                    <div>
                      <div style="font-weight:700;font-size:13.5px;">🪪 ${esc(ride.driverName)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted);">${esc(state.driver.vehicle)} · Placa <strong class="mono">${esc(state.driver.plate)}</strong></div>
                    </div>
                    <span class="badge badge-blue">★ ${state.driver.rating}</span>
                  </div>
                </div>
              `
              : `
                <div class="list-item" style="background:#fffbeb;border-color:var(--amber-border);margin-bottom:10px;">
                  <div style="font-size:12px;color:#92400e;font-weight:600;">
                    ⏳ Tu solicitud ya está publicada en el Tablero del Conductor. Cambia a la pestaña <strong>Conductor</strong> arriba para aceptarla y simular el viaje.
                  </div>
                </div>
              `
          }

          <div class="btn-row">
            ${
              ride.rideStatus === 'searching' || ride.rideStatus === 'assigned' || ride.rideStatus === 'in_progress'
                ? `<button type="button" class="btn btn-soft-red btn-sm" data-action="client-cancel" data-id="${esc(ride.id)}">Cancelar Viaje</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-action="new-quote">Cotizar Nuevo Viaje</button>`
            }
            ${
              ride.rideStatus === 'searching'
                ? `<button type="button" class="btn btn-outline btn-sm" data-goto-role="driver">Ir a Conductor →</button>`
                : `<button type="button" class="btn btn-outline btn-sm" data-goto-role="admin">Ver en Admin →</button>`
            }
          </div>
        </div>
      `;
      return;
    }

    // Client History tab
    container.innerHTML = `
      <div class="section-label">Historial de Viajes y Pagos</div>
      ${state.rides
        .map(
          (r) => `
          <div class="list-item">
            <div class="kv-row" style="margin-bottom:6px;">
              <strong class="mono" style="font-size:12.5px;">${esc(r.id)} · ${esc(r.escrowId)}</strong>
              ${getEscrowBadge(r)}
            </div>
            <div style="font-size:13px;font-weight:700;margin-bottom:4px;">${esc(r.originName)} → ${esc(r.destinationName)}</div>
            <div class="kv-row" style="font-size:12px;color:var(--text-secondary);">
              <span>${esc(r.createdAt)} · ${r.distanceKm} km</span>
              <span class="mono"><strong>${fmtBs(r.amountBs)}</strong> (${fmtUsdt(r.amountUsdt)})</span>
            </div>
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-outline btn-sm" data-action="inspect-client-ride" data-id="${esc(r.id)}">Ver en Monitor</button>
            </div>
          </div>
        `
        )
        .join('')}
    `;
  }

  // ---------- VISTA CONDUCTOR ----------
  function renderDriverView() {
    syncSubtabs('driver');
    const container = document.getElementById('driverContent');
    const tab = state.subtabs.driver;
    const searchingRides = state.rides.filter((r) => r.rideStatus === 'searching');
    const activeRide = getActiveDriverRide();

    if (tab === 'board') {
      container.innerHTML = `
        <div class="card card-dark">
          <div class="kv-row">
            <div>
              <div style="font-size:14px;font-weight:800;">${esc(state.driver.name)} · ★ ${state.driver.rating}</div>
              <div style="font-size:11.5px;color:#cbd5e1;">${esc(state.driver.vehicle)} · <span class="mono">${esc(state.driver.plate)}</span></div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:10px;color:#94a3b8;font-weight:700;">WALLET USDT</div>
              <div class="mono" style="font-size:16px;font-weight:800;color:#6ee7b7;">${fmtUsdt(state.driver.walletBalanceUsdt)}</div>
            </div>
          </div>
        </div>

        ${
          activeRide
            ? `
              <div class="card" style="border-color:var(--amber-border);background:var(--amber-bg);">
                <div class="kv-row">
                  <div style="font-size:12.5px;font-weight:700;color:#92400e;">Tienes el viaje <span class="mono">${esc(activeRide.id)}</span> activo</div>
                  <button type="button" class="btn btn-amber btn-sm" style="width:auto;" data-action="goto-driver-nav">Abrir Panel →</button>
                </div>
              </div>
            `
            : ''
        }

        <div class="section-label">Solicitudes Disponibles (${searchingRides.length})</div>
        ${
          searchingRides.length === 0
            ? `<div class="empty-state">No hay solicitudes pendientes ahora.<br/>Crea una nueva desde la vista <strong>Cliente</strong>.</div>`
            : searchingRides
                .map((r) => {
                  const estFee = round2(r.amountUsdt * (state.commissionPct / 100));
                  const estNet = round2(r.amountUsdt - estFee);
                  return `
                    <div class="list-item">
                      <div class="kv-row" style="margin-bottom:6px;">
                        <span class="badge badge-amber">● Escrow Garantizado</span>
                        <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${esc(r.id)} · ${r.distanceKm} km</span>
                      </div>
                      <div style="font-size:14px;font-weight:800;margin-bottom:6px;">
                        ${esc(r.originName)} → ${esc(r.destinationName)}
                      </div>
                      <div class="quote-box" style="margin-bottom:10px;padding:10px;">
                        <div class="kv-row">
                          <div>
                            <div style="font-size:10.5px;font-weight:700;color:var(--text-muted);">GANANCIA NETA ESTIMADA</div>
                            <div class="mono" style="font-size:19px;font-weight:800;color:var(--green);">${fmtUsdt(estNet)}</div>
                          </div>
                          <div style="text-align:right;font-size:11px;color:var(--text-secondary);">
                            <div>Bruto: <strong class="mono">${fmtUsdt(r.amountUsdt)}</strong></div>
                            <div>Fee (${state.commissionPct}%): <span class="mono">-${fmtUsdt(estFee)}</span></div>
                          </div>
                        </div>
                      </div>
                      <div class="kv-row" style="font-size:11.5px;color:var(--text-muted);margin-bottom:10px;">
                        <span>Cliente: ${esc(r.clientName)}</span>
                        <span>Pagado: ${fmtBs(r.amountBs)}</span>
                      </div>
                      <button type="button" class="btn btn-primary" data-action="driver-accept" data-id="${esc(r.id)}">
                        Aceptar Solicitud y Bloquear Pre-Orden
                      </button>
                    </div>
                  `;
                })
                .join('')
        }
      `;
      return;
    }

    if (tab === 'navigation') {
      const ride =
        activeRide ||
        state.rides.find((r) => r.driverId === state.driver.id && r.rideStatus === 'completed') ||
        null;

      if (!ride) {
        container.innerHTML = `<div class="empty-state">No tienes un viaje en curso.<br/>Acepta una carrera en el <strong>Tablero de Solicitudes</strong>.</div>`;
        return;
      }

      const feeNow = round2(ride.amountUsdt * (state.commissionPct / 100));
      const netNow = round2(ride.amountUsdt - feeNow);
      const escrowClass =
        ride.escrowStatus === 'released' ? 'released' : ride.escrowStatus === 'refunded' ? 'refunded' : '';
      const carProgress = ride.rideStatus === 'assigned' ? 0.15 : ride.rideStatus === 'in_progress' ? 0.62 : 1;

      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Panel de Navegación · <span class="mono">${esc(ride.id)}</span></h2>
              <p class="card-subtitle">${esc(getRideStatusLabel(ride.rideStatus))} · ${esc(ride.clientName)}</p>
            </div>
            ${getEscrowBadge(ride)}
          </div>

          <div class="map-box">
            ${renderRouteSvg(getZone(ride.originId), getZone(ride.destinationId), carProgress)}
            <div class="map-overlay-pills">
              <span class="map-pill">${esc(ride.originName)} → ${esc(ride.destinationName)}</span>
              <span class="map-pill">${ride.distanceKm} km · ${ride.durationMin} min</span>
            </div>
          </div>

          <div class="escrow-box ${escrowClass}">
            <div class="escrow-title-row">
              <span class="escrow-id">🔐 Pre-orden ${esc(ride.escrowId)}</span>
              <strong class="mono">${fmtUsdt(ride.amountUsdt)} Bruto</strong>
            </div>
            <div class="quote-breakdown">
              <div class="kv-row"><span>Wallet destino (${esc(state.driver.network)}):</span><strong class="mono">${esc(state.driver.walletAddress)}</strong></div>
              <div class="kv-row"><span>Comisión plataforma (${state.commissionPct}%):</span><span class="mono">-${fmtUsdt(feeNow)}</span></div>
              <div class="kv-row"><span>Neto a liberar para ti:</span><strong class="mono" style="font-size:13px;color:var(--green);">${fmtUsdt(netNow)}</strong></div>
            </div>
          </div>

          ${
            ride.rideStatus === 'assigned'
              ? `
                <div class="btn-row" style="margin-top:10px;">
                  <button type="button" class="btn btn-primary" data-action="driver-start" data-id="${esc(ride.id)}">▶ Iniciar Viaje</button>
                  <button type="button" class="btn btn-soft-red" data-action="driver-cancel" data-id="${esc(ride.id)}">Solicitar Cancelación</button>
                </div>
              `
              : ride.rideStatus === 'in_progress'
                ? `
                  <div class="btn-row" style="margin-top:10px;">
                    <button type="button" class="btn btn-green" data-action="driver-complete" data-id="${esc(ride.id)}">✓ Completar Viaje</button>
                    <button type="button" class="btn btn-soft-red" data-action="driver-cancel" data-id="${esc(ride.id)}">Solicitar Cancelación</button>
                  </div>
                `
                : `
                  <div class="btn-row" style="margin-top:10px;">
                    <button type="button" class="btn btn-outline" data-action="goto-driver-board">Volver a Solicitudes</button>
                    <button type="button" class="btn btn-green" data-action="goto-driver-wallet">Ver Billetera USDT</button>
                  </div>
                `
          }
        </div>
      `;
      return;
    }

    // Driver Wallet tab
    const settledRides = state.rides.filter(
      (r) => r.driverId === state.driver.id && r.escrowStatus === 'released'
    );
    const totalFeesPaid = round2(settledRides.reduce((acc, r) => acc + r.commissionUsdt, 0));
    const pendingEscrow = round2(
      state.rides
        .filter((r) => r.driverId === state.driver.id && r.escrowStatus === 'locked')
        .reduce((acc, r) => acc + r.driverNetUsdt, 0)
    );

    container.innerHTML = `
      <div class="wallet-hero">
        <div class="kv-row">
          <span style="font-size:11.5px;font-weight:700;opacity:0.85;">BALANCE DISPONIBLE USDT</span>
          <span class="badge badge-green" style="background:rgba(16,185,129,0.22);color:#a7f3d0;border-color:rgba(167,243,208,0.35);">Red ${esc(state.driver.network)}</span>
        </div>
        <div class="wallet-balance">${fmtUsdt(state.driver.walletBalanceUsdt)}</div>
        <div style="font-size:12px;opacity:0.85;" class="mono">≈ ${fmtBs(state.driver.walletBalanceUsdt * state.exchangeRateBs)} ref.</div>
        <div class="wallet-address">
          ${esc(state.driver.walletAddress)}
          <button type="button" class="copy-chip" style="margin-left:6px;" data-copy="${esc(state.driver.walletAddress)}">Copiar</button>
        </div>
        <div style="margin-top:12px;">
          <button type="button" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.25);" id="btnWithdrawDemo">
            Retirar Saldo a Billetera Externa
          </button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">En Custodia Asignada</div>
          <div class="kpi-value" style="color:var(--amber);">${fmtUsdt(pendingEscrow)}</div>
          <div class="kpi-sub">Pendiente de cierre/liberación</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Comisiones Descontadas</div>
          <div class="kpi-value">${fmtUsdt(totalFeesPaid)}</div>
          <div class="kpi-sub">${settledRides.length} viajes liquidados</div>
        </div>
      </div>

      <div class="section-label">Historial de Viajes Liquidados</div>
      ${
        settledRides.length === 0
          ? `<div class="empty-state">Aún no hay viajes liquidados.</div>`
          : settledRides
              .map(
                (r) => `
                <div class="list-item">
                  <div class="kv-row" style="margin-bottom:4px;">
                    <strong class="mono">${esc(r.id)} · ${esc(r.escrowId)}</strong>
                    <span class="badge badge-green">+${fmtUsdt(r.driverNetUsdt)}</span>
                  </div>
                  <div style="font-size:12.5px;font-weight:600;">${esc(r.originName)} → ${esc(r.destinationName)}</div>
                  <div class="kv-row" style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">
                    <span>Bruto: ${fmtUsdt(r.amountUsdt)}</span>
                    <span>Comisión (${r.commissionPct}%): -${fmtUsdt(r.commissionUsdt)}</span>
                  </div>
                </div>
              `
              )
              .join('')
      }

      <div class="section-label">Historial de Comisiones Descontadas</div>
      <div class="card" style="padding:10px 12px;">
        ${
          settledRides.length === 0
            ? `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:8px 0;">Sin comisiones registradas.</div>`
            : settledRides
                .map(
                  (r) => `
                  <div class="kv-row" style="padding:6px 0;border-bottom:1px solid var(--border);font-size:12px;">
                    <span><strong class="mono">${esc(r.escrowId)}</strong> · Fee ${r.commissionPct}%</span>
                    <strong class="mono" style="color:var(--red);">-${fmtUsdt(r.commissionUsdt)}</strong>
                  </div>
                `
                )
                .join('')
        }
      </div>
    `;
  }

  // ---------- VISTA ADMINISTRADOR ----------
  function renderAdminView() {
    syncSubtabs('admin');
    const container = document.getElementById('adminContent');
    const tab = state.subtabs.admin;

    const lockedRides = state.rides.filter((r) => r.escrowStatus === 'locked');
    const releasedRides = state.rides.filter((r) => r.escrowStatus === 'released');
    const refundedRides = state.rides.filter((r) => r.escrowStatus === 'refunded');

    const totalEscrowUsdt = round2(lockedRides.reduce((acc, r) => acc + r.amountUsdt, 0));
    const totalEscrowBs = round2(lockedRides.reduce((acc, r) => acc + r.amountBs, 0));
    const totalFeesUsdt = round2(releasedRides.reduce((acc, r) => acc + r.commissionUsdt, 0));
    const totalCollectedBs = round2(
      state.rides.filter((r) => r.escrowStatus !== 'refunded').reduce((acc, r) => acc + r.amountBs, 0)
    );

    if (tab === 'overview') {
      const filters = [
        { id: 'all', label: `Todos (${state.rides.length})` },
        { id: 'locked', label: `En Custodia (${lockedRides.length})` },
        { id: 'released', label: `Completados (${releasedRides.length})` },
        { id: 'refunded', label: `Cancelados (${refundedRides.length})` }
      ];

      const visibleRides = state.rides.filter((r) =>
        state.adminFilter === 'all' ? true : r.escrowStatus === state.adminFilter
      );

      container.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Custodia Activa (Escrow)</div>
            <div class="kpi-value" style="color:var(--amber);">${fmtUsdt(totalEscrowUsdt)}</div>
            <div class="kpi-sub">Respaldo: ${fmtBs(totalEscrowBs)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Comisiones Ganadas</div>
            <div class="kpi-value" style="color:var(--green);">${fmtUsdt(totalFeesUsdt)}</div>
            <div class="kpi-sub">${releasedRides.length} liquidados · ${refundedRides.length} anulados</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Recaudado Neto (Bs)</div>
            <div class="kpi-value" style="font-size:15px;">${fmtBs(totalCollectedBs)}</div>
            <div class="kpi-sub">Pago Móvil / Transf.</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Viajes en Curso / Buscando</div>
            <div class="kpi-value">${state.rides.filter((r) => ['searching', 'assigned', 'in_progress'].includes(r.rideStatus)).length}</div>
            <div class="kpi-sub">Tasa: ${state.exchangeRateBs.toFixed(2)} Bs/USDT</div>
          </div>
        </div>

        <div class="filter-pills">
          ${filters
            .map(
              (f) =>
                `<button type="button" class="filter-pill ${state.adminFilter === f.id ? 'active' : ''}" data-admin-filter="${f.id}">${esc(f.label)}</button>`
            )
            .join('')}
        </div>

        ${visibleRides
          .map(
            (r) => `
            <div class="list-item">
              <div class="kv-row" style="margin-bottom:5px;">
                <strong class="mono">${esc(r.id)} · ${esc(r.escrowId)}</strong>
                ${getEscrowBadge(r)}
              </div>
              <div style="font-size:13px;font-weight:700;">${esc(r.originName)} → ${esc(r.destinationName)}</div>
              <div class="kv-row" style="font-size:11.5px;color:var(--text-secondary);margin-top:4px;">
                <span>Estado: <strong>${esc(getRideStatusLabel(r.rideStatus))}</strong></span>
                <span class="mono">${fmtBs(r.amountBs)} · ${fmtUsdt(r.amountUsdt)}</span>
              </div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">
                ${esc(r.paymentMethod)} (${esc(r.paymentRef)}) · Conductor: ${esc(r.driverName || 'Sin asignar')}
              </div>
            </div>
          `
          )
          .join('')}
      `;
      return;
    }

    if (tab === 'escrow') {
      container.innerHTML = `
        <div class="card card-dark">
          <div class="kv-row">
            <div>
              <div style="font-size:11px;color:#94a3b8;font-weight:700;">FONDO TOTAL EN CUSTODIA</div>
              <div class="mono" style="font-size:22px;font-weight:800;color:#fbbf24;">${fmtUsdt(totalEscrowUsdt)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px;color:#94a3b8;">RESPALDO BANCARIO BS</div>
              <div class="mono" style="font-size:14px;font-weight:700;color:#f8fafc;">${fmtBs(totalEscrowBs)}</div>
            </div>
          </div>
        </div>

        <div class="section-label">Motor de Liberación y Reembolso (${lockedRides.length} Activas)</div>
        ${
          lockedRides.length === 0
            ? `<div class="empty-state">Todas las pre-órdenes han sido liquidadas o reembolsadas.</div>`
            : lockedRides
                .map((r) => {
                  const fee = round2(r.amountUsdt * (state.commissionPct / 100));
                  const net = round2(r.amountUsdt - fee);
                  return `
                    <div class="card" style="border-color:var(--amber-border);">
                      <div class="kv-row" style="margin-bottom:6px;">
                        <strong class="mono">${esc(r.escrowId)} (${esc(r.id)})</strong>
                        ${getEscrowBadge(r)}
                      </div>
                      <div style="font-size:13px;font-weight:700;margin-bottom:4px;">${esc(r.originName)} → ${esc(r.destinationName)}</div>
                      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:8px;">
                        Respaldo: <strong>${esc(r.paymentMethod)}</strong> · Ref <span class="mono">${esc(r.paymentRef)}</span> · <strong>${fmtBs(r.amountBs)}</strong>
                      </div>
                      <div class="escrow-box" style="margin:0 0 10px;padding:9px 10px;">
                        <div class="kv-row" style="font-size:12px;"><span>Pre-orden Bruta:</span><strong class="mono">${fmtUsdt(r.amountUsdt)}</strong></div>
                        <div class="kv-row" style="font-size:12px;"><span>Comisión App (${state.commissionPct}%):</span><strong class="mono">-${fmtUsdt(fee)}</strong></div>
                        <div class="kv-row" style="font-size:12.5px;"><span>Neto a Conductor (${esc(r.driverName || 'Por asignar')}):</span><strong class="mono" style="color:var(--green);">${fmtUsdt(net)}</strong></div>
                      </div>
                      <div class="btn-row">
                        <button type="button" class="btn btn-green btn-sm" data-action="admin-release" data-id="${esc(r.id)}">
                          ✓ Liberar USDT
                        </button>
                        <button type="button" class="btn btn-soft-red btn-sm" data-action="admin-refund-modal" data-id="${esc(r.id)}">
                          ✕ Anular / Reembolsar
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }

        <div class="section-label">Pre-órdenes Liquidadas / Reembolsadas</div>
        ${[...releasedRides, ...refundedRides]
          .map(
            (r) => `
            <div class="list-item">
              <div class="kv-row">
                <strong class="mono">${esc(r.escrowId)} · ${esc(r.id)}</strong>
                ${getEscrowBadge(r)}
              </div>
              <div class="kv-row" style="font-size:12px;color:var(--text-secondary);margin-top:4px;">
                <span>${esc(r.originName)} → ${esc(r.destinationName)}</span>
                <span class="mono">${fmtUsdt(r.amountUsdt)}</span>
              </div>
              ${
                r.refundPolicyNote
                  ? `<div style="font-size:11px;color:var(--red);margin-top:3px;">${esc(r.refundPolicyNote)}</div>`
                  : `<div style="font-size:11px;color:var(--green);margin-top:3px;">Abonado neto: ${fmtUsdt(r.driverNetUsdt)} · Comisión: ${fmtUsdt(r.commissionUsdt)}</div>`
              }
            </div>
          `
          )
          .join('')}
      `;
      return;
    }

    // Admin Fees & Commission Calculator tab
    const simBase = Number(state.simAmountUsdt || 15);
    const simFee = round2(simBase * (state.commissionPct / 100));
    const simDriver = round2(simBase - simFee);

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Configuración de Comisión</h2>
            <p class="card-subtitle">Se aplica al liberar pre-órdenes en custodia</p>
          </div>
          <span class="badge badge-blue mono" style="font-size:13px;">${state.commissionPct}%</span>
        </div>

        <input type="range" min="5" max="25" step="1" value="${state.commissionPct}" class="range-slider" id="rngCommission" aria-label="Porcentaje de comisión" />

        <div class="preset-row">
          ${[10, 12, 15, 18]
            .map(
              (p) =>
                `<button type="button" class="preset-btn ${state.commissionPct === p ? 'active' : ''}" data-preset-fee="${p}">${p}%</button>`
            )
            .join('')}
        </div>

        <div class="field" style="margin-top:10px;">
          <label for="inpExchangeRate">Tasa Referencial (Bs por 1 USDT)</label>
          <input type="number" step="0.10" min="1" class="input mono" id="inpExchangeRate" value="${state.exchangeRateBs.toFixed(2)}" />
        </div>

        <div class="toggle-row">
          <div>
            <div style="font-size:12.5px;font-weight:700;">Liberación automática al completar</div>
            <div style="font-size:11px;color:var(--text-muted);">Si se desactiva, el Admin aprueba manualmente en Custodia</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="chkAutoRelease" ${state.autoReleaseOnComplete ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Calculadora de Comisiones</h2>
            <p class="card-subtitle">Simula el reparto en USDT y su respaldo en Bs</p>
          </div>
        </div>

        <div class="field">
          <label for="inpSimUsdt">Monto del viaje en USDT</label>
          <input type="number" min="1" step="0.5" class="input mono" id="inpSimUsdt" value="${simBase}" />
        </div>

        <div class="quote-box" style="margin-bottom:0;" id="adminSimBreakdown">
          <div class="quote-breakdown">
            <div class="kv-row"><span>Cobro al Cliente (Bs):</span><strong class="mono" id="simClientBs">${fmtBs(simBase * state.exchangeRateBs)}</strong></div>
            <div class="kv-row"><span>Pre-orden Escrow Bruta:</span><strong class="mono">${fmtUsdt(simBase)}</strong></div>
            <div class="kv-row"><span>Comisión Plataforma (${state.commissionPct}%):</span><strong class="mono" style="color:var(--primary);">${fmtUsdt(simFee)}</strong></div>
            <div class="kv-row" style="padding-top:6px;border-top:1px dashed #cbd5e1;">
              <span style="font-weight:700;">Neto Wallet Conductor:</span>
              <strong class="mono" style="font-size:15px;color:var(--green);">${fmtUsdt(simDriver)}</strong>
            </div>
          </div>
        </div>
      </div>
    `;
  }


  // ================= SERVICE HUB & PARKING DEMO =================
  const LAST_SERVICE_KEY = 'rutapay_last_service_v1';
  const PARKING_BOOKINGS_KEY = 'rutapay_parking_bookings_v1';
  const PARKING_FILTER_KEY = 'rutapay_parking_filter_v1';
  const PARKING_SUBSCRIPTION_KEY = 'rutapay_parking_subscription_v1';
  // Coordenadas aproximadas de demostración en Caracas; no son aliados reales.
  const parkingLots = [
    { id: 'park-chacao', name: 'Estacionamiento Chacao Centro', address: 'Zona Chacao · ubicación aproximada de demostración', lat: 10.4961, lng: -66.8537, dailyRate: 8, slots: ['A-01','A-02','A-03','A-04'] },
    { id: 'park-altamira', name: 'Parking Plaza Altamira', address: 'Cerca de Plaza Altamira · ubicación aproximada de demostración', lat: 10.4952, lng: -66.8488, dailyRate: 10, slots: ['B-01','B-02','B-03'] },
    { id: 'park-mercedes', name: 'Estacionamiento Las Mercedes', address: 'Las Mercedes · ubicación aproximada de demostración', lat: 10.4805, lng: -66.8581, dailyRate: 7, slots: ['C-01','C-02','C-03','C-04','C-05'] }
  ];
  let parkingFilter = 'all';
  let parkingMap = null;
  let parkingMapMarkers = null;

  function initParkingMap() {
    const mapElement = document.getElementById('parkingMap');
    if (!mapElement || parkingMap || !window.L) return;
    parkingMap = window.L.map(mapElement, { scrollWheelZoom: false }).setView([10.491, -66.854], 13);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
    }).addTo(parkingMap);
    parkingMapMarkers = window.L.layerGroup().addTo(parkingMap);
    mapElement.addEventListener('focusin', () => parkingMap?.scrollWheelZoom.enable());
    mapElement.addEventListener('focusout', () => parkingMap?.scrollWheelZoom.disable());
  }

  function renderParkingMap(lots, bookings, today, tomorrow) {
    initParkingMap();
    if (!parkingMap || !parkingMapMarkers) {
      const mapElement = document.getElementById('parkingMap');
      if (mapElement) mapElement.innerHTML = '<div class="parking-map-fallback">El mapa no está disponible sin conexión. Puedes seguir consultando la lista de estacionamientos.</div>';
      return;
    }
    parkingMapMarkers.clearLayers();
    const points = [];
    lots.forEach((lot) => {
      const available = lot.slots.filter((slot) => !bookings.some((b) =>
        b.lotId === lot.id && b.slot === slot && b.status === 'confirmed' &&
        (b.startDate || today) <= tomorrow && (b.endDate || today) >= today
      ));
      const marker = window.L.marker([lot.lat, lot.lng]).addTo(parkingMapMarkers);
      marker.bindPopup(`<strong>${esc(lot.name)}</strong><br>${esc(lot.address)}<br><b>${available.length} de ${lot.slots.length}</b> puestos libres<br>${fmtUsdt(lot.dailyRate)} por día · precio ficticio<br><small>Ubicación aproximada de demostración</small>`);
      points.push([lot.lat, lot.lng]);
    });
    if (points.length > 1) parkingMap.fitBounds(points, { padding: [24, 24], maxZoom: 14 });
    else if (points.length === 1) parkingMap.setView(points[0], 15);
    else parkingMap.setView([10.491, -66.854], 12);
    window.setTimeout(() => parkingMap.invalidateSize(), 80);
  }

  function getParkingBookings() {
    try {
      const value = JSON.parse(localStorage.getItem(PARKING_BOOKINGS_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }

  function setServiceScreen(service) {
    const home = document.getElementById('serviceHome');
    const taxi = document.getElementById('taxiApp');
    const parking = document.getElementById('parkingScreen');
    home.classList.toggle('hidden', service !== 'home');
    taxi.classList.toggle('hidden', service !== 'taxi');
    parking.classList.toggle('hidden', service !== 'parking');
    if (service === 'taxi' || service === 'parking') {
      try { localStorage.setItem(LAST_SERVICE_KEY, service); } catch (_) {}
    }
    if (service === 'parking') renderParking();
    if (service === 'home') renderLastServiceNote();
    const viewport = document.getElementById('appShell');
    if (viewport) viewport.scrollTop = 0;
  }

  function renderLastServiceNote() {
    const note = document.getElementById('lastServiceNote');
    if (!note) return;
    let last = '';
    try { last = localStorage.getItem(LAST_SERVICE_KEY) || ''; } catch (_) {}
    if (!last) {
      note.classList.add('hidden');
      note.textContent = '';
      return;
    }
    const label = last === 'taxi' ? 'Taxi' : 'Estacionamientos';
    note.classList.remove('hidden');
    note.innerHTML = `Tu último servicio fue <strong>${label}</strong>. <button type="button" class="last-service-link" data-open-service="${last}">Continuar en ${label} →</button>`;
  }

  function localDateOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
  }

  function renderParking() {
    const results = document.getElementById('parkingResults');
    if (!results) return;
    const query = (document.getElementById('parkingSearch')?.value || '').trim().toLocaleLowerCase('es');
    const bookings = getParkingBookings();
    const today = localDateOffset(0);
    const tomorrow = localDateOffset(1);
    const filtered = parkingLots.filter((lot) => {
      const matchesQuery = `${lot.name} ${lot.address}`.toLocaleLowerCase('es').includes(query);
      const available = lot.slots.some((slot) => !bookings.some((b) =>
        b.lotId === lot.id && b.slot === slot && b.status === 'confirmed' &&
        (b.startDate || today) <= tomorrow && (b.endDate || today) >= today
      ));
      return matchesQuery && (parkingFilter !== 'available' || available);
    });
    document.querySelectorAll('[data-parking-filter]').forEach((button) => {
      button.classList.toggle('active', button.dataset.parkingFilter === parkingFilter);
    });
    renderParkingMap(filtered, bookings, today, tomorrow);
    let subscription = null;
    try { subscription = JSON.parse(localStorage.getItem(PARKING_SUBSCRIPTION_KEY) || 'null'); } catch (_) {}
    const subStatus = document.getElementById('parkingSubscriptionStatus');
    const subButton = document.getElementById('btnParkingSubscription');
    if (subStatus) subStatus.textContent = subscription?.active ? `Suscripción de prueba activa hasta ${subscription.expiresAt}.` : 'Sin suscripción activa.';
    if (subButton) subButton.textContent = subscription?.active ? 'Suscripción de prueba activa' : 'Activar suscripción simulada';
    if (!filtered.length) {
      results.innerHTML = '<div class="parking-empty">No encontramos estacionamientos que coincidan. Prueba con otra zona o cambia el filtro.</div>';
      const bookingContainer = document.getElementById('parkingMyBookings');
      if (bookingContainer) {
        const mine = bookings.filter((b) => b.status === 'confirmed').slice().reverse();
        bookingContainer.innerHTML = mine.length ? mine.map((b) => `<article class="parking-booking-item"><strong>${esc(b.lotName)} · puesto ${esc(b.slot)}</strong><p>Reserva ${esc(b.id)} · ${esc(b.startDate || 'Hoy')} a ${esc(b.endDate || 'Hoy')}<br>Total simulado: ${fmtUsdt(b.total || b.dailyRate)} · Pago ficticio</p><button type="button" data-parking-cancel="${esc(b.id)}">Cancelar reserva</button></article>`).join('') : '<div class="parking-empty">Todavía no tienes reservas de demostración.</div>';
      }
      return;
    }
    results.innerHTML = filtered.map((lot) => {
      const available = lot.slots.filter((slot) => !bookings.some((b) =>
        b.lotId === lot.id && b.slot === slot && b.status === 'confirmed' &&
        (b.startDate || today) <= tomorrow && (b.endDate || today) >= today
      ));
      const mine = bookings.filter((b) => b.lotId === lot.id && b.status === 'confirmed');
      const availabilityLabel = available.length ? `${available.length} puestos libres` : 'Sin puestos';
      return `<article class="parking-card" data-lot-card="${esc(lot.id)}">
        <div class="parking-card-top"><div><h3>${esc(lot.name)}</h3><div class="parking-address">⌖ ${esc(lot.address)}</div></div>
        <span class="parking-availability ${available.length ? '' : 'none'}">${availabilityLabel}</span></div>
        <div class="parking-meta"><div class="parking-price">${fmtUsdt(lot.dailyRate)} <small>por día · precio ficticio</small></div><div class="parking-address">${lot.slots.length} puestos totales</div></div>
        <div class="parking-date-row">
          <label>Entrada<input type="date" data-parking-start min="${today}" value="${today}"></label>
          <label>Salida<input type="date" data-parking-end min="${today}" value="${tomorrow}"></label>
        </div>
        <button type="button" data-parking-reserve="${esc(lot.id)}">Consultar y reservar puesto</button>
        ${mine.length ? `<div class="parking-address" style="margin-top:10px;color:#087f73;">Reservas de prueba: ${mine.length}</div>` : ''}
      </article>`;
    }).join('');
    const bookingContainer = document.getElementById('parkingMyBookings');
    if (bookingContainer) {
      const mine = bookings.filter((b) => b.status === 'confirmed').slice().reverse();
      bookingContainer.innerHTML = mine.length ? mine.map((b) => `<article class="parking-booking-item">
        <strong>${esc(b.lotName)} · puesto ${esc(b.slot)}</strong>
        <p>Reserva ${esc(b.id)} · ${esc(b.startDate || 'Hoy')} a ${esc(b.endDate || 'Hoy')}<br>Total simulado: ${fmtUsdt(b.total || b.dailyRate)} · Pago ficticio</p>
        <button type="button" data-parking-cancel="${esc(b.id)}">Cancelar reserva</button>
      </article>`).join('') : '<div class="parking-empty">Todavía no tienes reservas de demostración.</div>';
    }
  }

  function reserveParking(lotId, card) {
    const lot = parkingLots.find((item) => item.id === lotId);
    if (!lot || !card) return;
    const startDate = card.querySelector('[data-parking-start]')?.value;
    const endDate = card.querySelector('[data-parking-end]')?.value;
    const today = localDateOffset(0);
    if (!startDate || !endDate || startDate < today || endDate < startDate) {
      showToast('Revisa las fechas: la salida debe ser igual o posterior a la entrada.', 'amber');
      return;
    }
    const days = Math.max(1, Math.ceil((new Date(`${endDate}T12:00:00`) - new Date(`${startDate}T12:00:00`)) / 86400000) + 1);
    const bookings = getParkingBookings();
    const slot = lot.slots.find((item) => !bookings.some((b) =>
      b.lotId === lot.id && b.slot === item && b.status === 'confirmed' &&
      (b.startDate || today) <= endDate && (b.endDate || today) >= startDate
    ));
    if (!slot) {
      showToast('No hay puestos libres para todo ese intervalo. Prueba otras fechas.', 'amber');
      renderParking();
      return;
    }
    const booking = {
      id: `RP-${Date.now().toString(36).toUpperCase()}`,
      lotId: lot.id,
      lotName: lot.name,
      slot,
      startDate,
      endDate,
      days,
      dailyRate: lot.dailyRate,
      total: round2(days * lot.dailyRate),
      status: 'confirmed',
      paymentStatus: 'simulated-approved',
      createdAt: new Date().toISOString()
    };
    bookings.push(booking);
    try { localStorage.setItem(PARKING_BOOKINGS_KEY, JSON.stringify(bookings)); } catch (_) {}
    renderParking();
    showToast(`Reserva ${booking.id}: ${slot}, ${days} día(s), ${fmtUsdt(booking.total)}. Pago simulado aprobado.`, 'green');
  }

  function renderAll() {
    renderHeaderAndBadges();
    if (state.activeRole === 'client') renderClientView();
    if (state.activeRole === 'driver') renderDriverView();
    if (state.activeRole === 'admin') renderAdminView();
  }

  // ================= EVENT DELEGATION =================
  document.addEventListener('click', (e) => {
    const target = e.target;

    const serviceButton = target.closest('[data-open-service]');
    if (serviceButton) {
      setServiceScreen(serviceButton.dataset.openService);
      return;
    }
    if (target.closest('[data-back-home]') || target.closest('#btnServiceHome')) {
      setServiceScreen('home');
      return;
    }
    const parkingFilterButton = target.closest('[data-parking-filter]');
    if (parkingFilterButton) {
      parkingFilter = parkingFilterButton.dataset.parkingFilter;
      renderParking();
      return;
    }
    const parkingReserveButton = target.closest('[data-parking-reserve]');
    if (parkingReserveButton) {
      reserveParking(parkingReserveButton.dataset.parkingReserve, parkingReserveButton.closest('[data-lot-card]'));
      return;
    }
    if (target.closest('#btnParkingSubscription')) {
      let current = null;
      try { current = JSON.parse(localStorage.getItem(PARKING_SUBSCRIPTION_KEY) || 'null'); } catch (_) {}
      if (current?.active) {
        showToast('La suscripción de demostración ya está activa.', 'amber');
      } else {
        const expiry = new Date();
        expiry.setFullYear(expiry.getFullYear() + 1);
        const subscription = { id: `SUB-${Date.now().toString(36).toUpperCase()}`, active: true, simulated: true, startedAt: new Date().toISOString(), expiresAt: expiry.toISOString().slice(0, 10), benefitsConfigured: false };
        try { localStorage.setItem(PARKING_SUBSCRIPTION_KEY, JSON.stringify(subscription)); } catch (_) {}
        renderParking();
        showToast('Suscripción anual de demostración activada; no se realizó ningún cobro real.', 'green');
      }
      return;
    }
    const cancelParkingButton = target.closest('[data-parking-cancel]');
    if (cancelParkingButton) {
      const id = cancelParkingButton.dataset.parkingCancel;
      const bookings = getParkingBookings();
      const booking = bookings.find((b) => b.id === id && b.status === 'confirmed');
      if (booking) {
        booking.status = 'cancelled';
        booking.paymentStatus = 'simulated-cancelled';
        try { localStorage.setItem(PARKING_BOOKINGS_KEY, JSON.stringify(bookings)); } catch (_) {}
        renderParking();
        showToast(`Reserva ${id} cancelada en la simulación.`, 'amber');
      }
      return;
    }

    // Role Tabs
    const roleTab = target.closest('.role-tab');
    if (roleTab) {
      state.activeRole = roleTab.dataset.role;
      saveState();
      renderAll();
      return;
    }

    // Subtabs
    const subtab = target.closest('.subtab');
    if (subtab) {
      const parentId = subtab.parentElement.id;
      const role = parentId.replace('Subtabs', '');
      state.subtabs[role] = subtab.dataset.subtab;
      saveState();
      renderAll();
      return;
    }

    // Reset Demo
    if (target.closest('#btnResetDemo')) {
      state = createInitialState();
      saveState();
      renderAll();
      showToast('Datos de demostración reiniciados.', 'amber');
      return;
    }

    // Swap Route
    if (target.closest('#btnSwapRoute')) {
      const tmp = state.quoteDraft.originId;
      state.quoteDraft.originId = state.quoteDraft.destinationId;
      state.quoteDraft.destinationId = tmp;
      saveState();
      renderClientView();
      return;
    }

    // Tier selection
    const tierBtn = target.closest('[data-tier]');
    if (tierBtn) {
      state.quoteDraft.tierId = tierBtn.dataset.tier;
      saveState();
      renderClientView();
      return;
    }

    // Payment method toggle
    const payMethodBtn = target.closest('[data-pay-method]');
    if (payMethodBtn) {
      state.quoteDraft.paymentMethod = payMethodBtn.dataset.payMethod;
      saveState();
      renderClientView();
      return;
    }

    // Copy helper
    const copyChip = target.closest('[data-copy]');
    if (copyChip) {
      const text = copyChip.dataset.copy;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast(`Copiado: ${text}`, 'green');
      return;
    }

    // Auto fill demo reference
    if (target.closest('#btnAutoRef')) {
      const prefix = state.quoteDraft.paymentMethod === 'pago_movil' ? 'PM' : 'TR';
      const rnd = Math.floor(100000 + Math.random() * 899999);
      state.quoteDraft.reference = `${prefix}-${rnd}`;
      const inp = document.getElementById('inpPayRef');
      if (inp) inp.value = state.quoteDraft.reference;
      saveState();
      return;
    }

    // Confirm Payment
    if (target.closest('#btnConfirmPay')) {
      createRideAndLockEscrow();
      return;
    }

    // Quick go to role
    const gotoRole = target.closest('[data-goto-role]');
    if (gotoRole) {
      state.activeRole = gotoRole.dataset.gotoRole;
      if (state.activeRole === 'admin') state.subtabs.admin = 'escrow';
      saveState();
      renderAll();
      return;
    }

    // Action buttons
    const actBtn = target.closest('[data-action]');
    if (actBtn) {
      const action = actBtn.dataset.action;
      const id = actBtn.dataset.id;

      if (action === 'new-quote') {
        state.subtabs.client = 'quote';
        saveState();
        renderAll();
      } else if (action === 'inspect-client-ride') {
        state.activeClientRideId = id;
        state.subtabs.client = 'monitor';
        saveState();
        renderAll();
      } else if (action === 'client-cancel') {
        requestCancellation(id, 'client');
      } else if (action === 'driver-accept') {
        acceptRideAsDriver(id);
      } else if (action === 'driver-start') {
        startRideAsDriver(id);
      } else if (action === 'driver-complete') {
        completeRideAsDriver(id);
      } else if (action === 'driver-cancel') {
        requestCancellation(id, 'driver');
      } else if (action === 'goto-driver-nav') {
        state.subtabs.driver = 'navigation';
        renderAll();
      } else if (action === 'goto-driver-board') {
        state.subtabs.driver = 'board';
        renderAll();
      } else if (action === 'goto-driver-wallet') {
        state.subtabs.driver = 'wallet';
        renderAll();
      } else if (action === 'admin-release') {
        releaseEscrowToDriver(id, 'Admin');
      } else if (action === 'admin-refund-modal') {
        const ride = state.rides.find((r) => r.id === id);
        if (!ride) return;
        openSheet(`
          <h3 style="margin:0 0 6px;font-size:16px;">Ejecutar Anulación y Reembolso</h3>
          <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-secondary);">
            Pre-orden <strong class="mono">${esc(ride.escrowId)}</strong> (${fmtUsdt(ride.amountUsdt)} / ${fmtBs(ride.amountBs)}). Selecciona la política de devolución al cliente:
          </p>
          <div style="display:grid;gap:8px;">
            <button type="button" class="btn btn-red" data-confirm-refund="${esc(ride.id)}" data-pct="100">
              Reembolso Total 100% (${fmtBs(ride.amountBs)})
            </button>
            <button type="button" class="btn btn-soft-red" data-confirm-refund="${esc(ride.id)}" data-pct="85">
              Reembolso Parcial 85% (${fmtBs(ride.amountBs * 0.85)}) · Cargo operativo 15%
            </button>
            <button type="button" class="btn btn-outline" id="btnCloseSheet">Cerrar</button>
          </div>
        `);
      }
      return;
    }

    // Confirm refund inside bottom sheet
    const refundConfirm = target.closest('[data-confirm-refund]');
    if (refundConfirm) {
      const id = refundConfirm.dataset.confirmRefund;
      const pct = Number(refundConfirm.dataset.pct);
      closeSheet();
      executeRefund(id, pct);
      return;
    }

    if (target.id === 'btnCloseSheet' || target.id === 'sheetBackdrop') {
      closeSheet();
      return;
    }

    // Withdraw demo in Driver Wallet
    if (target.closest('#btnWithdrawDemo')) {
      if (state.driver.walletBalanceUsdt <= 0) {
        showToast('Tu balance disponible es 0.00 USDT.', 'amber');
        return;
      }
      openSheet(`
        <h3 style="margin:0 0 6px;font-size:16px;">Retiro a Wallet Externa</h3>
        <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-secondary);">
          Red <strong>${esc(state.driver.network)}</strong> · Dirección <span class="mono">${esc(state.driver.walletAddress)}</span>
        </p>
        <div class="quote-box">
          <div class="kv-row"><span>Saldo a transferir:</span><strong class="mono">${fmtUsdt(state.driver.walletBalanceUsdt)}</strong></div>
          <div class="kv-row"><span>Fee de red estimado:</span><strong class="mono">0.00 USDT (Subsidiado)</strong></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-outline" id="btnCloseSheet">Cancelar</button>
          <button type="button" class="btn btn-green" id="btnExecuteWithdraw">Confirmar Retiro</button>
        </div>
      `);
      return;
    }

    if (target.id === 'btnExecuteWithdraw') {
      const withdrawn = state.driver.walletBalanceUsdt;
      state.driver.walletBalanceUsdt = 0;
      closeSheet();
      saveState();
      renderAll();
      showToast(`Retiro enviado: ${fmtUsdt(withdrawn)} hacia ${state.driver.walletAddress}.`, 'green');
      return;
    }

    // Admin filter pills
    const filterPill = target.closest('[data-admin-filter]');
    if (filterPill) {
      state.adminFilter = filterPill.dataset.adminFilter;
      saveState();
      renderAdminView();
      return;
    }

    // Admin fee preset buttons
    const presetBtn = target.closest('[data-preset-fee]');
    if (presetBtn) {
      state.commissionPct = Number(presetBtn.dataset.presetFee);
      saveState();
      renderAll();
      showToast(`Comisión actualizada a ${state.commissionPct}%.`, 'amber');
    }
  });

  // Inputs & Selects live binding
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'parkingSearch') {
      renderParking();
    } else if (t.id === 'inpPayRef') {
      state.quoteDraft.reference = t.value;
      saveState();
    } else if (t.id === 'rngCommission') {
      state.commissionPct = Number(t.value);
      saveState();
      renderAll();
    } else if (t.id === 'inpExchangeRate') {
      const v = Number(t.value);
      if (v > 0) {
        state.exchangeRateBs = round2(v);
        saveState();
        renderHeaderAndBadges();
        const simBsEl = document.getElementById('simClientBs');
        if (simBsEl) {
          const simBase = Number(state.simAmountUsdt || 15);
          simBsEl.textContent = fmtBs(simBase * state.exchangeRateBs);
        }
      }
    } else if (t.id === 'inpSimUsdt') {
      state.simAmountUsdt = Math.max(0, Number(t.value) || 0);
      renderAdminView();
      const inp = document.getElementById('inpSimUsdt');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'selOrigin') {
      state.quoteDraft.originId = t.value;
      saveState();
      renderClientView();
    } else if (t.id === 'selDestination') {
      state.quoteDraft.destinationId = t.value;
      saveState();
      renderClientView();
    } else if (t.id === 'selSenderBank') {
      state.quoteDraft.senderBank = t.value;
      saveState();
    } else if (t.id === 'chkAutoRelease') {
      state.autoReleaseOnComplete = t.checked;
      saveState();
      showToast(
        t.checked
          ? 'Liquidación automática activada al completar viajes.'
          : 'Modo revisión manual activado: el Admin libera los USDT.',
        'amber'
      );
    }
  });

  // Initial boot: present the service chooser; preserve the original taxi state and roles.
  renderAll();
  setServiceScreen('home');
})();
