window.RUTAPAY_PARKING = (function () {
  const { VEHICLE_TYPES, CANCELLATION_POLICY, toLocalDateInput, createRelativeIso, createInitialParkingState } =
    window.RUTAPAY_PARKING_DATA;

  const STORAGE_KEY = 'rutapay_parking_state_v1';
  let state = loadState();

  // Ephemeral UI state (not persisted financial data)
  const ui = {
    activeTab: 'explore', // explore | reservations | subscriptions | ally | admin
    searchQuery: '',
    filterVehicle: 'all',
    filterMaxDaily: '',
    filterOnlyAvailable: false,
    filterOpenInInterval: false,
    intervalStart: createRelativeIso(1, 10, 0),
    intervalEnd: createRelativeIso(1, 14, 0),
    selectedLotId: null,
    selectedSpotId: null,
    bookingPlate: '',
    bookingVehicleType: 'sedan',
    bookingPaymentOutcome: 'approved',
    bookingMethod: 'Pago Móvil (Simulado)',
    lastConfirmation: null,
    allyLotId: null,
    adminSection: 'lots', // lots | plans | reservations | incidents
    editingPlanId: null
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.lots) && Array.isArray(parsed.reservations) && Array.isArray(parsed.plans)) {
          return parsed;
        }
      }
    } catch (_) {
      // Ignore storage errors
    }
    return createInitialParkingState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore quota errors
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

  function getExchangeRate() {
    if (window.RUTAPAY_TAXI && typeof window.RUTAPAY_TAXI.getSummary === 'function') {
      const rate = window.RUTAPAY_TAXI.getSummary().exchangeRateBs;
      if (rate > 0) return rate;
    }
    return state.exchangeRateBs || 52.40;
  }

  function fmtUsd(n) {
    return `$${round2(n).toFixed(2)}`;
  }

  function fmtBs(usd) {
    const bs = round2(usd * getExchangeRate());
    return `${bs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`;
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-VE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getCurrentUser() {
    if (window.RUTAPAY_AUTH && typeof window.RUTAPAY_AUTH.validateSession === 'function') {
      const v = window.RUTAPAY_AUTH.validateSession();
      if (v.status === 'valid') return v.user;
    }
    return null;
  }

  function canAccessAllyLot(user, lot) {
    if (!user || !lot) return false;
    if (user.role === 'admin') return true;
    return user.role === 'ally' && Boolean(user.allyId) && lot.allyId === user.allyId;
  }

  function showToast(msg, variant = 'green') {
    if (typeof window.RUTAPAY_TOAST === 'function') {
      window.RUTAPAY_TOAST(msg, variant);
    }
  }

  // ================= CORE LOGIC: INTERVALS, AVAILABILITY & PRICING =================
  function parseLocalIso(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
    const as = parseLocalIso(aStart);
    const ae = parseLocalIso(aEnd);
    const bs = parseLocalIso(bStart);
    const be = parseLocalIso(bEnd);
    if (!as || !ae || !bs || !be) return false;
    return as.getTime() < be.getTime() && ae.getTime() > bs.getTime();
  }

  function parseHmToMin(hm) {
    const parts = String(hm || '00:00').split(':');
    return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
  }

  function isLotReservable(lot) {
    return Boolean(lot && lot.approvalStatus === 'approved' && lot.operationalStatus === 'active');
  }

  function isWithinOperatingHours(lot, startIso, endIso) {
    const start = parseLocalIso(startIso);
    const end = parseLocalIso(endIso);
    if (!start || !end || end <= start) {
      return { ok: false, reason: 'El intervalo de entrada y salida no es válido.' };
    }

    const closedDays = Array.isArray(lot.closedDays) ? lot.closedDays : [];
    const openMin = parseHmToMin(lot.openTime);
    const closeMin = parseHmToMin(lot.closeTime);

    // Check start day & end day when same-day; for multi-day verify no closed day in between
    const cursor = new Date(start);
    cursor.setHours(0, 0, 0, 0);
    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);

    let guard = 0;
    while (cursor <= endDay && guard < 32) {
      if (closedDays.includes(cursor.getDay())) {
        const dayNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
        return { ok: false, reason: `Cerrado los ${dayNames[cursor.getDay()]}.` };
      }
      cursor.setDate(cursor.getDate() + 1);
      guard++;
    }

    const startMin = start.getHours() * 60 + start.getMinutes();
    const endMin = end.getHours() * 60 + end.getMinutes();
    const sameDay =
      start.getFullYear() === end.getFullYear() &&
      start.getMonth() === end.getMonth() &&
      start.getDate() === end.getDate();

    if (startMin < openMin || startMin >= closeMin) {
      return { ok: false, reason: `Entrada fuera de horario (${lot.openTime}–${lot.closeTime}).` };
    }
    if (sameDay && endMin > closeMin) {
      return { ok: false, reason: `Salida fuera de horario (${lot.openTime}–${lot.closeTime}).` };
    }
    if (!sameDay && endMin > closeMin) {
      return { ok: false, reason: `Salida fuera de horario (${lot.openTime}–${lot.closeTime}).` };
    }
    return { ok: true, reason: '' };
  }

  function findOverlappingBlock(lotId, spotId, startIso, endIso) {
    return (
      state.blocks.find(
        (b) =>
          b.lotId === lotId &&
          (b.spotId === null || b.spotId === spotId) &&
          intervalsOverlap(b.start, b.end, startIso, endIso)
      ) || null
    );
  }

  function findOverlappingReservation(spotId, startIso, endIso, excludeResId = null) {
    return (
      state.reservations.find(
        (r) =>
          r.spotId === spotId &&
          r.id !== excludeResId &&
          (r.status === 'confirmed' || r.status === 'pending') &&
          intervalsOverlap(r.start, r.end, startIso, endIso)
      ) || null
    );
  }

  function getSpotAvailability(lot, spot, startIso, endIso, excludeResId = null) {
    if (!lot || !spot) {
      return { physicalStatus: 'out_of_service', intervalStatus: 'out_of_service', reservable: false, reason: 'Puesto inválido.' };
    }
    if (!isLotReservable(lot)) {
      return {
        physicalStatus: spot.status,
        intervalStatus: 'lot_inactive',
        reservable: false,
        reason:
          lot.approvalStatus !== 'approved'
            ? 'Estacionamiento pendiente de aprobación administrativa.'
            : 'Estacionamiento suspendido o inactivo temporalmente.'
      };
    }
    if (spot.status === 'out_of_service') {
      return {
        physicalStatus: spot.status,
        intervalStatus: 'out_of_service',
        reservable: false,
        reason: 'Puesto marcado fuera de servicio.'
      };
    }

    const hoursCheck = isWithinOperatingHours(lot, startIso, endIso);
    if (!hoursCheck.ok) {
      return {
        physicalStatus: spot.status,
        intervalStatus: 'closed',
        reservable: false,
        reason: hoursCheck.reason
      };
    }

    const block = findOverlappingBlock(lot.id, spot.id, startIso, endIso);
    if (block) {
      return {
        physicalStatus: spot.status,
        intervalStatus: 'blocked',
        reservable: false,
        reason: `Cierre/mantenimiento: ${block.reason}`
      };
    }

    const conflict = findOverlappingReservation(spot.id, startIso, endIso, excludeResId);
    if (conflict) {
      return {
        physicalStatus: spot.status,
        intervalStatus: 'reserved',
        reservable: false,
        reason: `Reservado (${conflict.id}: ${fmtDateTime(conflict.start)} – ${fmtDateTime(conflict.end)}).`
      };
    }

    // Notice: physical status 'occupied' NOW does NOT block a future interval reservation!
    const startDate = parseLocalIso(startIso);
    const isStartingNow = startDate && Math.abs(startDate.getTime() - Date.now()) < 30 * 60 * 1000;
    if (spot.status === 'occupied' && isStartingNow) {
      return {
        physicalStatus: 'occupied',
        intervalStatus: 'occupied',
        reservable: false,
        reason: 'Puesto ocupado físicamente en este momento.'
      };
    }

    return {
      physicalStatus: spot.status,
      intervalStatus: 'available',
      reservable: true,
      reason:
        spot.status === 'occupied'
          ? 'Ocupado ahora, pero disponible para el intervalo futuro seleccionado.'
          : 'Disponible durante todo el intervalo.'
    };
  }

  function getLotIntervalStats(lot, startIso, endIso, vehicleType = 'all') {
    const spots = lot.spots.filter((s) => (vehicleType === 'all' ? true : s.vehicleType === vehicleType));
    const evaluated = spots.map((s) => ({ spot: s, avail: getSpotAvailability(lot, s, startIso, endIso) }));
    const availableCount = evaluated.filter((e) => e.avail.reservable).length;
    const occupiedNowCount = lot.spots.filter((s) => s.status === 'occupied').length;
    const outOfServiceCount = lot.spots.filter((s) => s.status === 'out_of_service').length;
    const hoursCheck = isWithinOperatingHours(lot, startIso, endIso);
    return { total: lot.spots.length, filteredTotal: spots.length, availableCount, occupiedNowCount, outOfServiceCount, hoursCheck, evaluated };
  }

  function getActiveSubscriptionForUser(userId) {
    if (!userId) return null;
    const today = toLocalDateInput(new Date());
    const subs = state.subscriptions.filter((s) => s.userId === userId);
    for (const s of subs) {
      if (s.status === 'active' && s.endDate < today) {
        s.status = 'expired';
      }
    }
    const active = subs.find((s) => s.status === 'active' && s.startDate <= today && s.endDate >= today) || null;
    return active;
  }

  function getLatestSubscriptionForUser(userId) {
    if (!userId) return null;
    getActiveSubscriptionForUser(userId); // ensure expired state synced
    const subs = state.subscriptions.filter((s) => s.userId === userId);
    return subs[subs.length - 1] || null;
  }

  function calculateParkingPrice(lot, startIso, endIso, userId = null) {
    const start = parseLocalIso(startIso);
    const end = parseLocalIso(endIso);
    if (!lot || !start || !end || end <= start) {
      return { valid: false, error: 'Selecciona fecha y hora de salida posterior a la entrada.' };
    }

    const diffMs = end.getTime() - start.getTime();
    const rawHours = diffMs / (1000 * 60 * 60);
    const hours = Math.max(1, Math.ceil(rawHours));

    const fullDays = Math.floor(hours / 24);
    const remHours = hours % 24;
    const remCost = remHours === 0 ? 0 : Math.min(remHours * lot.hourlyRateUsd, lot.dailyRateUsd);
    const baseAmountUsd = round2(fullDays * lot.dailyRateUsd + remCost);
    const dailyCapApplied = remHours > 0 && remHours * lot.hourlyRateUsd > lot.dailyRateUsd;

    let discountUsd = 0;
    let includedBenefitUsd = 0;
    let appliedPlanId = null;
    let appliedPlanName = null;
    let appliedBenefitNote = dailyCapApplied
      ? `Tope tarifa diaria aplicada (${fmtUsd(lot.dailyRateUsd)}/día).`
      : '';

    const activeSub = userId ? getActiveSubscriptionForUser(userId) : null;
    if (activeSub && lot.subscriptionDiscountAllowed) {
      const plan = state.plans.find((p) => p.id === activeSub.planId && p.active);
      if (plan && Array.isArray(plan.applicableAllyIds) && plan.applicableAllyIds.includes(lot.allyId)) {
        appliedPlanId = plan.id;
        appliedPlanName = plan.name;

        let remainingHours = hours;
        const notes = [];

        if (plan.includedStaysPerMonth > 0 && activeSub.staysUsedThisMonth < plan.includedStaysPerMonth && plan.includedHoursPerStay > 0) {
          const freeHours = Math.min(remainingHours, plan.includedHoursPerStay);
          const freeFullDays = Math.floor(freeHours / 24);
          const freeRem = freeHours % 24;
          const freeValue = Math.min(baseAmountUsd, round2(freeFullDays * lot.dailyRateUsd + Math.min(freeRem * lot.hourlyRateUsd, lot.dailyRateUsd)));
          includedBenefitUsd = freeValue;
          remainingHours = Math.max(0, remainingHours - freeHours);
          notes.push(`${freeHours}h incluidas (${plan.name})`);
        }

        const afterIncluded = round2(Math.max(0, baseAmountUsd - includedBenefitUsd));
        if (afterIncluded > 0 && plan.discountPct > 0) {
          discountUsd = round2(afterIncluded * (plan.discountPct / 100));
          notes.push(`${plan.discountPct}% dto. suscripción`);
        }

        if (notes.length > 0) {
          appliedBenefitNote = notes.join(' + ') + (dailyCapApplied ? ' · Tope diario' : '');
        }
      }
    }

    const finalAmountUsd = round2(Math.max(0, baseAmountUsd - includedBenefitUsd - discountUsd));
    return {
      valid: true,
      hours,
      fullDays,
      remHours,
      dailyCapApplied,
      baseAmountUsd,
      includedBenefitUsd,
      discountUsd,
      finalAmountUsd,
      finalAmountBs: round2(finalAmountUsd * getExchangeRate()),
      appliedPlanId,
      appliedPlanName,
      appliedBenefitNote
    };
  }

  // ================= CORE MUTATIONS (WITH DATA-LAYER VALIDATION) =================
  function createReservation({ lotId, spotId, start, end, vehiclePlate, vehicleType, paymentOutcome = 'approved', method = 'Pago Móvil (Simulado)', user }) {
    if (!user) return { ok: false, error: 'Debes iniciar sesión para reservar.' };
    const lot = state.lots.find((l) => l.id === lotId);
    if (!lot) return { ok: false, error: 'Estacionamiento no encontrado.' };
    if (!isLotReservable(lot)) {
      return { ok: false, error: 'Este estacionamiento no está autorizado u operativo para reservas.' };
    }
    const spot = lot.spots.find((s) => s.id === spotId);
    if (!spot) return { ok: false, error: 'Selecciona un puesto individual válido.' };

    const cleanVehicle = vehicleType || spot.vehicleType;
    if (!lot.vehicleTypes.includes(cleanVehicle)) {
      return { ok: false, error: 'Este estacionamiento no admite el tipo de vehículo seleccionado.' };
    }
    const cleanPlate = String(vehiclePlate || '').trim().toUpperCase();
    if (cleanPlate.length < 4) {
      return { ok: false, error: 'Ingresa una placa válida (mínimo 4 caracteres).' };
    }

    const avail = getSpotAvailability(lot, spot, start, end);
    if (!avail.reservable) {
      return { ok: false, error: avail.reason };
    }

    const price = calculateParkingPrice(lot, start, end, user.id);
    if (!price.valid) {
      return { ok: false, error: price.error };
    }

    const seq = Math.floor(8100 + Math.random() * 1800);
    const paymentId = `PAY-${seq}`;
    const resId = `RES-${seq}`;
    const nowIso = new Date().toISOString().slice(0, 16);

    // Handle simulated payment rejection without blocking the spot!
    if (paymentOutcome === 'rejected') {
      state.payments.unshift({
        id: paymentId,
        kind: 'reservation',
        refId: null,
        userId: user.id,
        amountUsd: price.finalAmountUsd,
        amountBs: price.finalAmountBs,
        status: 'rejected',
        method,
        createdAt: nowIso,
        simulated: true
      });
      saveState();
      return {
        ok: false,
        paymentRejected: true,
        paymentId,
        error: `Pago simulado rechazado (${paymentId}). El puesto ${spot.code} no fue reservado.`
      };
    }

    const status = paymentOutcome === 'pending' ? 'pending' : 'confirmed';
    const paymentStatus = paymentOutcome === 'pending' ? 'pending' : 'approved';

    const reservation = {
      id: resId,
      lotId: lot.id,
      spotId: spot.id,
      spotCode: spot.code,
      userId: user.id,
      userName: user.name,
      vehiclePlate: cleanPlate,
      vehicleType: cleanVehicle,
      start,
      end,
      hours: price.hours,
      baseAmountUsd: price.baseAmountUsd,
      discountUsd: price.discountUsd,
      includedBenefitUsd: price.includedBenefitUsd,
      finalAmountUsd: price.finalAmountUsd,
      finalAmountBs: price.finalAmountBs,
      appliedPlanId: price.appliedPlanId,
      appliedBenefitNote: price.appliedBenefitNote,
      status,
      paymentId,
      paymentStatus,
      simulated: true,
      createdAt: nowIso
    };

    state.reservations.unshift(reservation);
    state.payments.unshift({
      id: paymentId,
      kind: 'reservation',
      refId: resId,
      userId: user.id,
      amountUsd: price.finalAmountUsd,
      amountBs: price.finalAmountBs,
      status: paymentStatus,
      method,
      createdAt: nowIso,
      simulated: true
    });

    if (price.includedBenefitUsd > 0 && status === 'confirmed') {
      const sub = getActiveSubscriptionForUser(user.id);
      if (sub) sub.staysUsedThisMonth = (sub.staysUsedThisMonth || 0) + 1;
    }

    saveState();
    return { ok: true, reservation, paymentId, paymentStatus };
  }

  function cancelReservation(resId, user) {
    const res = state.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, error: 'Reserva no encontrada.' };
    const lot = state.lots.find((l) => l.id === res.lotId);
    const isOwner = user && res.userId === user.id;
    const isAllowedManager = canAccessAllyLot(user, lot);
    if (!isOwner && !isAllowedManager) {
      return { ok: false, error: 'No tienes permiso para cancelar esta reserva.' };
    }
    if (res.status === 'cancelled' || res.status === 'completed' || res.status === 'expired') {
      return { ok: false, error: 'Esta reserva ya no puede cancelarse.' };
    }

    const startDate = parseLocalIso(res.start);
    const hoursUntil = startDate ? (startDate.getTime() - Date.now()) / (1000 * 60 * 60) : 0;
    const refundPct =
      res.paymentStatus === 'pending'
        ? 0
        : hoursUntil >= CANCELLATION_POLICY.freeCancelHoursBefore
          ? 100
          : CANCELLATION_POLICY.lateCancelRefundPct;
    const refundUsd = round2(res.finalAmountUsd * (refundPct / 100));

    res.status = 'cancelled';
    res.paymentStatus = 'cancelled';
    res.cancelNote =
      refundPct === 0
        ? 'Reserva pendiente cancelada sin cargo (simulado).'
        : `Cancelada · Reembolso simulado ${refundPct}% (${fmtUsd(refundUsd)} / ${fmtBs(refundUsd)}).`;

    const pay = state.payments.find((p) => p.id === res.paymentId);
    if (pay) pay.status = 'cancelled';

    saveState();
    return { ok: true, reservation: res, refundPct, refundUsd };
  }

  function subscribeToPlan(planId, user, paymentOutcome = 'approved', autoRenew = false) {
    if (!user) return { ok: false, error: 'Inicia sesión para gestionar suscripciones.' };
    const plan = state.plans.find((p) => p.id === planId && p.active);
    if (!plan) return { ok: false, error: 'Plan no disponible.' };

    const seq = Math.floor(400 + Math.random() * 599);
    const payId = `PAY-SUB-${seq}`;
    const today = new Date();
    const end = new Date(today);
    end.setDate(end.getDate() + (plan.durationDays || 365));

    if (paymentOutcome === 'rejected') {
      state.payments.unshift({
        id: payId,
        kind: 'subscription',
        refId: null,
        userId: user.id,
        amountUsd: plan.annualPriceUsd,
        amountBs: round2(plan.annualPriceUsd * getExchangeRate()),
        status: 'rejected',
        method: 'Simulador RutaPay',
        createdAt: toLocalDateInput(today),
        simulated: true
      });
      saveState();
      return { ok: false, error: `Pago de suscripción simulado rechazado (${payId}).` };
    }

    // Cancel any previously active subscription for this user to avoid duplicates
    state.subscriptions
      .filter((s) => s.userId === user.id && s.status === 'active')
      .forEach((s) => {
        s.status = 'cancelled';
      });

    const sub = {
      id: `SUB-${seq}`,
      userId: user.id,
      planId: plan.id,
      status: paymentOutcome === 'pending' ? 'pending' : 'active',
      startDate: toLocalDateInput(today),
      endDate: toLocalDateInput(end),
      autoRenew: Boolean(autoRenew),
      pricePaidUsd: plan.annualPriceUsd,
      staysUsedThisMonth: 0,
      simulatedPaymentId: payId,
      paymentStatus: paymentOutcome === 'pending' ? 'pending' : 'approved',
      simulated: true
    };
    state.subscriptions.push(sub);
    state.payments.unshift({
      id: payId,
      kind: 'subscription',
      refId: sub.id,
      userId: user.id,
      amountUsd: plan.annualPriceUsd,
      amountBs: round2(plan.annualPriceUsd * getExchangeRate()),
      status: sub.paymentStatus,
      method: 'Simulador RutaPay',
      createdAt: toLocalDateInput(today),
      simulated: true
    });
    saveState();
    return { ok: true, subscription: sub, plan };
  }

  // Ally & Admin mutations with client-side role checks
  function updateSpotStatus(lotId, spotId, newStatus, user) {
    const lot = state.lots.find((l) => l.id === lotId);
    if (!canAccessAllyLot(user, lot)) return { ok: false, error: 'Sin permiso sobre este estacionamiento.' };
    if (!['available', 'occupied', 'out_of_service'].includes(newStatus)) return { ok: false, error: 'Estado inválido.' };
    const spot = lot.spots.find((s) => s.id === spotId);
    if (!spot) return { ok: false, error: 'Puesto no encontrado.' };
    spot.status = newStatus;
    saveState();
    return { ok: true, spot };
  }

  function addBlock({ lotId, spotId, start, end, reason }, user) {
    const lot = state.lots.find((l) => l.id === lotId);
    if (!canAccessAllyLot(user, lot)) return { ok: false, error: 'Sin permiso sobre este estacionamiento.' };
    if (!parseLocalIso(start) || !parseLocalIso(end) || parseLocalIso(end) <= parseLocalIso(start)) {
      return { ok: false, error: 'Define un intervalo válido de cierre o mantenimiento.' };
    }
    const block = {
      id: `BLK-${Math.floor(550 + Math.random() * 440)}`,
      lotId: lot.id,
      spotId: spotId || null,
      start,
      end,
      reason: String(reason || 'Mantenimiento programado').trim(),
      createdBy: user.id
    };
    state.blocks.unshift(block);
    saveState();
    return { ok: true, block };
  }

  function updateLotApproval(lotId, { approvalStatus, operationalStatus }, user) {
    if (!user || user.role !== 'admin') return { ok: false, error: 'Solo el administrador puede aprobar o suspender aliados.' };
    const lot = state.lots.find((l) => l.id === lotId);
    if (!lot) return { ok: false, error: 'Estacionamiento no encontrado.' };
    if (approvalStatus) lot.approvalStatus = approvalStatus;
    if (operationalStatus) lot.operationalStatus = operationalStatus;
    saveState();
    return { ok: true, lot };
  }

  // ================= BADGE HELPERS =================
  function getLotStatusBadge(lot) {
    if (lot.approvalStatus === 'pending') return '<span class="badge badge-amber">● Pendiente aprobación</span>';
    if (lot.approvalStatus === 'rejected') return '<span class="badge badge-red">● Rechazado</span>';
    if (lot.operationalStatus === 'suspended') return '<span class="badge badge-red">● Suspendido</span>';
    if (lot.operationalStatus === 'inactive') return '<span class="badge badge-neutral">● Inactivo</span>';
    return '<span class="badge badge-teal">● Operativo</span>';
  }

  function getSpotBadge(avail) {
    if (avail.intervalStatus === 'available') return '<span class="badge badge-teal">● Disponible</span>';
    if (avail.intervalStatus === 'reserved') return '<span class="badge badge-amber">● Reservado</span>';
    if (avail.intervalStatus === 'occupied') return '<span class="badge badge-blue">● Ocupado ahora</span>';
    if (avail.intervalStatus === 'blocked') return '<span class="badge badge-amber">● Mantenimiento</span>';
    if (avail.intervalStatus === 'closed') return '<span class="badge badge-neutral">● Fuera de horario</span>';
    return '<span class="badge badge-red">● Fuera de servicio</span>';
  }

  function getReservationBadge(status) {
    const map = {
      confirmed: '<span class="badge badge-teal">● Confirmada</span>',
      pending: '<span class="badge badge-amber">● Pendiente pago</span>',
      cancelled: '<span class="badge badge-red">● Cancelada</span>',
      expired: '<span class="badge badge-neutral">● Expirada</span>',
      completed: '<span class="badge badge-blue">● Completada</span>'
    };
    return map[status] || `<span class="badge badge-neutral">${esc(status)}</span>`;
  }

  function getPaymentBadge(status) {
    const map = {
      approved: '<span class="badge badge-green">Aprobado (Sim.)</span>',
      pending: '<span class="badge badge-amber">Pendiente (Sim.)</span>',
      rejected: '<span class="badge badge-red">Rechazado (Sim.)</span>',
      cancelled: '<span class="badge badge-neutral">Cancelado</span>'
    };
    return map[status] || `<span class="badge badge-neutral">${esc(status)}</span>`;
  }

  function renderSchematicMap(lots) {
    const dots = lots
      .map((lot) => {
        const stats = getLotIntervalStats(lot, ui.intervalStart, ui.intervalEnd, ui.filterVehicle);
        const color = !isLotReservable(lot) ? '#94a3b8' : stats.availableCount > 0 ? '#14b8a6' : '#f59e0b';
        const isSel = ui.selectedLotId === lot.id;
        return `
          <g class="pk-map-pin" data-pk-select-lot="${esc(lot.id)}" style="cursor:pointer;">
            <circle cx="${lot.coords.x}" cy="${lot.coords.y}" r="${isSel ? 13 : 9}" fill="${color}" opacity="0.24"/>
            <circle cx="${lot.coords.x}" cy="${lot.coords.y}" r="${isSel ? 7 : 5.5}" fill="${color}" stroke="#ffffff" stroke-width="1.8"/>
            <text x="${lot.coords.x}" y="${lot.coords.y - 11}" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-weight="700" font-family="Inter, sans-serif">P${lot.id.slice(-1)} · ${stats.availableCount}</text>
          </g>`;
      })
      .join('');

    return `
      <div class="map-box pk-schematic-wrap">
        <div class="pk-map-disclaimer">
          <span>Vista esquemática referencial (sin proveedor cartográfico real)</span>
        </div>
        <svg class="map-svg" viewBox="0 0 340 128" xmlns="http://www.w3.org/2000/svg" aria-label="Ubicación esquemática de estacionamientos demo">
          <defs>
            <pattern id="pkGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>
            </pattern>
          </defs>
          <rect width="340" height="128" rx="10" fill="#0b2236"/>
          <rect width="340" height="128" rx="10" fill="url(#pkGrid)"/>
          <path d="M 20 92 Q 160 55 320 82" stroke="rgba(148,163,184,0.2)" stroke-width="2.5" fill="none"/>
          <path d="M 55 24 Q 185 45 305 110" stroke="rgba(148,163,184,0.15)" stroke-width="2" fill="none"/>
          ${dots}
        </svg>
        <div class="map-overlay-pills">
          <span class="map-pill">● Verde: con puestos</span>
          <span class="map-pill">● Ámbar: sin cupo</span>
        </div>
      </div>`;
  }

  // ================= VIEW RENDERERS =================
  function renderExplore(container, user) {
    // Confirmation receipt view
    if (ui.lastConfirmation) {
      const r = ui.lastConfirmation;
      const lot = state.lots.find((l) => l.id === r.lotId);
      container.innerHTML = `
        <div class="card pk-confirm-card">
          <div class="pk-confirm-icon">✓</div>
          <h2 class="card-title" style="text-align:center;font-size:18px;">
            ${r.status === 'confirmed' ? 'Reserva Confirmada' : 'Reserva Registrada (Pendiente)'}
          </h2>
          <p class="card-subtitle" style="text-align:center;margin-bottom:14px;">
            Operación <strong>simulada</strong> — no se realizó ningún cobro real.
          </p>
          <div class="pk-receipt">
            <div class="kv-row"><span>ID Reserva</span><strong class="mono">${esc(r.id)}</strong></div>
            <div class="kv-row"><span>ID Pago Simulado</span><strong class="mono">${esc(r.paymentId)}</strong></div>
            <div class="kv-row"><span>Estacionamiento</span><strong>${esc(lot ? lot.name : r.lotId)}</strong></div>
            <div class="kv-row"><span>Puesto asignado</span><strong class="mono">${esc(r.spotCode)}</strong></div>
            <div class="kv-row"><span>Vehículo / Placa</span><strong class="mono">${esc(r.vehiclePlate)}</strong></div>
            <div class="kv-row"><span>Entrada</span><strong>${fmtDateTime(r.start)}</strong></div>
            <div class="kv-row"><span>Salida</span><strong>${fmtDateTime(r.end)}</strong></div>
            <div class="kv-row"><span>Estado reserva</span>${getReservationBadge(r.status)}</div>
            <div class="kv-row"><span>Estado pago</span>${getPaymentBadge(r.paymentStatus)}</div>
            <div class="kv-row pk-receipt-total">
              <span>Total simulado</span>
              <span class="mono">${fmtUsd(r.finalAmountUsd)} · ${fmtBs(r.finalAmountUsd)}</span>
            </div>
          </div>
          <p class="pk-policy-note">${esc(CANCELLATION_POLICY.summary)}</p>
          <div class="btn-row" style="margin-top:12px;">
            <button type="button" class="btn btn-outline btn-sm" data-pk-action="close-confirm">Explorar más</button>
            <button type="button" class="btn btn-teal btn-sm" data-pk-tab="reservations">Ver Mis Reservas</button>
          </div>
        </div>`;
      return;
    }

    // Detail & Reservation Flow for a Selected Lot
    if (ui.selectedLotId) {
      const lot = state.lots.find((l) => l.id === ui.selectedLotId);
      if (!lot) {
        ui.selectedLotId = null;
      } else {
        const reservable = isLotReservable(lot);
        const hoursCheck = isWithinOperatingHours(lot, ui.intervalStart, ui.intervalEnd);
        const price = calculateParkingPrice(lot, ui.intervalStart, ui.intervalEnd, user ? user.id : null);
        const selectedSpot = lot.spots.find((s) => s.id === ui.selectedSpotId) || null;
        const selectedAvail = selectedSpot
          ? getSpotAvailability(lot, selectedSpot, ui.intervalStart, ui.intervalEnd)
          : null;

        container.innerHTML = `
          <div class="pk-detail-top">
            <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-pk-action="back-catalog">← Volver al catálogo</button>
            ${getLotStatusBadge(lot)}
          </div>

          <div class="card">
            <div class="pk-lot-banner" style="background:linear-gradient(135deg, ${esc(lot.accentColor || '#0f4c5c')} 0%, #0f2942 100%);">
              <div class="pk-lot-banner-tag">DEMO · ${esc(lot.zone)}</div>
              <h2 class="pk-lot-banner-title">${esc(lot.name)}</h2>
              <p class="pk-lot-banner-addr">📍 ${esc(lot.address)}</p>
            </div>
            <p style="font-size:12.5px;color:var(--text-secondary);margin:10px 0;">${esc(lot.description)}</p>
            <div class="pk-meta-grid">
              <div class="pk-meta-chip"><span>Horario</span><strong>${esc(lot.openTime)} – ${esc(lot.closeTime)}</strong></div>
              <div class="pk-meta-chip"><span>Tarifa / hora</span><strong class="mono">${fmtUsd(lot.hourlyRateUsd)}</strong></div>
              <div class="pk-meta-chip"><span>Tope diario</span><strong class="mono">${fmtUsd(lot.dailyRateUsd)}</strong></div>
              <div class="pk-meta-chip"><span>Capacidad</span><strong>${lot.spots.length} puestos</strong></div>
            </div>
            <div class="pk-vehicle-tags">
              ${lot.vehicleTypes.map((vt) => `<span class="badge badge-neutral">${VEHICLE_TYPES[vt]?.icon || '🚗'} ${VEHICLE_TYPES[vt]?.label || vt}</span>`).join('')}
              ${lot.subscriptionDiscountAllowed ? '<span class="badge badge-teal">Acepta beneficios suscripción</span>' : '<span class="badge badge-neutral">Sin dto. suscripción</span>'}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">1. Fecha y horario de estadía</h3>
                <p class="card-subtitle">La disponibilidad se calcula para todo el intervalo</p>
              </div>
            </div>
            <div class="pk-interval-grid">
              <div class="field">
                <label for="pkStartInput">Entrada</label>
                <input type="datetime-local" class="input mono" id="pkStartInput" value="${esc(ui.intervalStart)}" />
              </div>
              <div class="field">
                <label for="pkEndInput">Salida</label>
                <input type="datetime-local" class="input mono" id="pkEndInput" value="${esc(ui.intervalEnd)}" />
              </div>
            </div>
            ${!hoursCheck.ok ? `<div class="pk-alert pk-alert-amber">⚠️ ${esc(hoursCheck.reason)}</div>` : ''}
            ${!reservable ? `<div class="pk-alert pk-alert-red">🚫 Este estacionamiento no admite reservas en su estado actual.</div>` : ''}
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">2. Selecciona un puesto individual</h3>
                <p class="card-subtitle">Diferenciamos ocupación actual vs. reservas futuras</p>
              </div>
            </div>
            <div class="pk-spot-legend">
              <span><i class="dot dot-teal"></i> Disponible</span>
              <span><i class="dot dot-amber"></i> Reservado/Bloq.</span>
              <span><i class="dot dot-red"></i> Fuera de serv.</span>
            </div>
            <div class="pk-spot-grid">
              ${lot.spots
                .map((spot) => {
                  const av = getSpotAvailability(lot, spot, ui.intervalStart, ui.intervalEnd);
                  const isSel = ui.selectedSpotId === spot.id;
                  const stateCls = !av.reservable
                    ? av.intervalStatus === 'reserved' || av.intervalStatus === 'blocked'
                      ? 'spot-busy'
                      : 'spot-off'
                    : 'spot-free';
                  const physNote =
                    spot.status === 'occupied' && av.reservable
                      ? 'Ocupado ahora · Libre en horario'
                      : av.intervalStatus === 'available'
                        ? 'Libre'
                        : av.intervalStatus === 'reserved'
                          ? 'Reservado'
                          : av.intervalStatus === 'blocked'
                            ? 'Bloqueado'
                            : av.intervalStatus === 'closed'
                              ? 'Cerrado'
                              : 'Fuera serv.';
                  return `
                    <button type="button" class="pk-spot-btn ${stateCls} ${isSel ? 'selected' : ''}" data-pk-pick-spot="${esc(spot.id)}" ${!av.reservable ? 'title="' + esc(av.reason) + '"' : ''}>
                      <span class="pk-spot-code mono">${esc(spot.code)}</span>
                      <span class="pk-spot-type">${VEHICLE_TYPES[spot.vehicleType]?.icon || '🚗'} ${esc(spot.level.split('·')[0].trim())}</span>
                      <span class="pk-spot-status">${esc(physNote)}</span>
                    </button>`;
                })
                .join('')}
            </div>
            ${
              selectedSpot && selectedAvail
                ? `<div class="pk-alert ${selectedAvail.reservable ? 'pk-alert-teal' : 'pk-alert-red'}" style="margin-top:10px;">
                    <strong>Puesto ${esc(selectedSpot.code)}:</strong> ${esc(selectedAvail.reason)}
                   </div>`
                : ''
            }
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">3. Confirmar reserva y pago simulado</h3>
                <p class="card-subtitle">No hay pasarelas ni cobros reales en esta versión</p>
              </div>
              <span class="badge badge-amber">SIMULADO</span>
            </div>

            <div class="pk-interval-grid">
              <div class="field">
                <label for="pkPlateInput">Placa del vehículo</label>
                <input type="text" class="input mono" id="pkPlateInput" placeholder="Ej: AA123BC" value="${esc(ui.bookingPlate)}" maxlength="12" />
              </div>
              <div class="field">
                <label for="pkVehicleSelect">Tipo de vehículo</label>
                <select class="input" id="pkVehicleSelect">
                  ${lot.vehicleTypes.map((vt) => `<option value="${vt}" ${ui.bookingVehicleType === vt ? 'selected' : ''}>${VEHICLE_TYPES[vt]?.label || vt}</option>`).join('')}
                </select>
              </div>
            </div>

            ${
              price.valid
                ? `
                <div class="quote-box">
                  <div class="kv-row"><span>Duración estimada</span><strong class="mono">${price.hours} hora(s)</strong></div>
                  <div class="kv-row"><span>Subtotal tarifa base</span><span class="mono">${fmtUsd(price.baseAmountUsd)}</span></div>
                  ${price.includedBenefitUsd > 0 ? `<div class="kv-row" style="color:var(--green);"><span>Beneficio horas incluidas</span><strong class="mono">-${fmtUsd(price.includedBenefitUsd)}</strong></div>` : ''}
                  ${price.discountUsd > 0 ? `<div class="kv-row" style="color:var(--green);"><span>Descuento suscripción</span><strong class="mono">-${fmtUsd(price.discountUsd)}</strong></div>` : ''}
                  ${price.appliedBenefitNote ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${esc(price.appliedBenefitNote)}</div>` : ''}
                  <div class="kv-row pk-price-total">
                    <strong>Total simulado</strong>
                    <div style="text-align:right;">
                      <div class="mono" style="font-size:18px;font-weight:800;">${fmtUsd(price.finalAmountUsd)}</div>
                      <div class="mono" style="font-size:11px;color:var(--text-muted);">${fmtBs(price.finalAmountUsd)}</div>
                    </div>
                  </div>
                </div>`
                : `<div class="pk-alert pk-alert-amber">${esc(price.error)}</div>`
            }

            <div class="field">
              <label for="pkPayOutcome">Resultado del pago simulado (para pruebas)</label>
              <select class="input" id="pkPayOutcome">
                <option value="approved" ${ui.bookingPaymentOutcome === 'approved' ? 'selected' : ''}>Aprobar pago y confirmar reserva</option>
                <option value="pending" ${ui.bookingPaymentOutcome === 'pending' ? 'selected' : ''}>Dejar pago pendiente</option>
                <option value="rejected" ${ui.bookingPaymentOutcome === 'rejected' ? 'selected' : ''}>Simular pago rechazado</option>
              </select>
            </div>

            <p class="pk-policy-note" style="margin-bottom:10px;">${esc(CANCELLATION_POLICY.summary)}</p>

            <button type="button" class="btn btn-teal" id="pkBtnConfirmBooking" ${!reservable || !selectedAvail?.reservable || !price.valid ? 'disabled' : ''}>
              ${selectedSpot ? `Confirmar Puesto ${esc(selectedSpot.code)} (Simulado)` : 'Selecciona un puesto disponible'}
            </button>
          </div>`;
        return;
      }
    }

    // Catalog Search & Discovery
    const q = ui.searchQuery.trim().toLowerCase();
    const maxDaily = ui.filterMaxDaily ? Number(ui.filterMaxDaily) : null;

    // Only approved & operational lots shown in public catalog
    const catalogLots = state.lots.filter((lot) => isLotReservable(lot));
    const filteredLots = catalogLots.filter((lot) => {
      if (q) {
        const hay = `${lot.name} ${lot.zone} ${lot.address} ${lot.landmark}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (ui.filterVehicle !== 'all' && !lot.vehicleTypes.includes(ui.filterVehicle)) return false;
      if (maxDaily && maxDaily > 0 && lot.dailyRateUsd > maxDaily) return false;
      const stats = getLotIntervalStats(lot, ui.intervalStart, ui.intervalEnd, ui.filterVehicle);
      if (ui.filterOnlyAvailable && stats.availableCount === 0) return false;
      if (ui.filterOpenInInterval && !stats.hoursCheck.ok) return false;
      return true;
    });

    container.innerHTML = `
      <div class="pk-demo-banner">
        <span>ℹ️ Datos de prueba · Los pagos y ubicaciones de estacionamientos aliados son simulados.</span>
      </div>

      <div class="card">
        <div class="field" style="margin-bottom:8px;">
          <label for="pkSearchInput">Buscar por nombre, zona, dirección o referencia</label>
          <input type="search" class="input" id="pkSearchInput" placeholder="Ej: Altamira, Las Mercedes, Metro..." value="${esc(ui.searchQuery)}" />
        </div>

        <div class="pk-interval-grid">
          <div class="field" style="margin-bottom:8px;">
            <label for="pkCatStart">Entrada</label>
            <input type="datetime-local" class="input mono" id="pkCatStart" value="${esc(ui.intervalStart)}" />
          </div>
          <div class="field" style="margin-bottom:8px;">
            <label for="pkCatEnd">Salida</label>
            <input type="datetime-local" class="input mono" id="pkCatEnd" value="${esc(ui.intervalEnd)}" />
          </div>
        </div>

        <div class="pk-filter-row">
          <select class="input" id="pkFilterVehicle" aria-label="Tipo de vehículo">
            <option value="all" ${ui.filterVehicle === 'all' ? 'selected' : ''}>Todos los vehículos</option>
            ${Object.values(VEHICLE_TYPES).map((v) => `<option value="${v.id}" ${ui.filterVehicle === v.id ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
          <input type="number" min="1" step="1" class="input mono" id="pkFilterMaxDaily" placeholder="Tope $/día" value="${esc(ui.filterMaxDaily)}" aria-label="Tarifa máxima diaria" />
        </div>

        <div class="pk-check-row">
          <label class="pk-check-label">
            <input type="checkbox" id="pkFilterAvail" ${ui.filterOnlyAvailable ? 'checked' : ''} />
            <span>Solo con puestos libres</span>
          </label>
          <label class="pk-check-label">
            <input type="checkbox" id="pkFilterOpen" ${ui.filterOpenInInterval ? 'checked' : ''} />
            <span>Abierto en horario</span>
          </label>
        </div>
      </div>

      ${renderSchematicMap(filteredLots.length > 0 ? filteredLots : catalogLots)}

      <div class="section-label">Estacionamientos Aliados Operativos (${filteredLots.length})</div>

      ${
        filteredLots.length === 0
          ? `<div class="empty-state">
              <p style="margin:0 0 10px;font-weight:600;">No encontramos estacionamientos con esos filtros.</p>
              <button type="button" class="btn btn-outline btn-sm" style="width:auto;" data-pk-action="clear-filters">Limpiar filtros</button>
             </div>`
          : `<div class="pk-catalog-grid">
              ${filteredLots
                .map((lot) => {
                  const stats = getLotIntervalStats(lot, ui.intervalStart, ui.intervalEnd, ui.filterVehicle);
                  return `
                    <article class="card pk-lot-card">
                      <div class="kv-row" style="align-items:flex-start;margin-bottom:6px;">
                        <div>
                          <h3 class="card-title">${esc(lot.name)}</h3>
                          <p class="card-subtitle">📍 ${esc(lot.address)} · ${esc(lot.zone)}</p>
                        </div>
                        <span class="badge ${stats.availableCount > 0 ? 'badge-teal' : 'badge-amber'}">${stats.availableCount} libre(s)</span>
                      </div>
                      <div class="pk-lot-meta-line">
                        <span>🕒 ${esc(lot.openTime)}–${esc(lot.closeTime)}</span>
                        <span class="mono"><strong>${fmtUsd(lot.hourlyRateUsd)}/h</strong> · tope ${fmtUsd(lot.dailyRateUsd)}/d</span>
                      </div>
                      <div class="pk-vehicle-tags" style="margin:8px 0;">
                        ${lot.vehicleTypes.map((vt) => `<span class="badge badge-neutral">${VEHICLE_TYPES[vt]?.icon || ''} ${VEHICLE_TYPES[vt]?.label || vt}</span>`).join('')}
                        ${!stats.hoursCheck.ok ? `<span class="badge badge-amber">Fuera de horario</span>` : ''}
                      </div>
                      <button type="button" class="btn btn-teal btn-sm" data-pk-select-lot="${esc(lot.id)}">
                        Ver puestos y reservar →
                      </button>
                    </article>`;
                })
                .join('')}
             </div>`
      }`;
  }

  function renderReservations(container, user) {
    const mine = state.reservations.filter((r) => user && r.userId === user.id);
    container.innerHTML = `
      <div class="card pk-policy-card">
        <strong style="font-size:12.5px;">Política de cancelación y llegada</strong>
        <p class="pk-policy-note" style="margin:4px 0 0;">${esc(CANCELLATION_POLICY.summary)}</p>
      </div>
      <div class="section-label">Mis Reservas (${mine.length})</div>
      ${
        mine.length === 0
          ? `<div class="empty-state">Aún no tienes reservas de estacionamiento.<br/>Explora aliados operativos para reservar un puesto.</div>`
          : mine
              .map((r) => {
                const lot = state.lots.find((l) => l.id === r.lotId);
                const canCancel = r.status === 'confirmed' || r.status === 'pending';
                return `
                  <div class="list-item">
                    <div class="kv-row" style="margin-bottom:6px;">
                      <strong class="mono">${esc(r.id)} · Puesto ${esc(r.spotCode)}</strong>
                      ${getReservationBadge(r.status)}
                    </div>
                    <div style="font-size:13.5px;font-weight:700;margin-bottom:3px;">${esc(lot ? lot.name : r.lotId)}</div>
                    <div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px;">
                      ${fmtDateTime(r.start)} → ${fmtDateTime(r.end)} (${r.hours}h) · Placa <strong class="mono">${esc(r.vehiclePlate)}</strong>
                    </div>
                    <div class="kv-row" style="font-size:12px;margin-bottom:6px;">
                      <span>Pago <span class="mono">${esc(r.paymentId)}</span> ${getPaymentBadge(r.paymentStatus)}</span>
                      <strong class="mono">${fmtUsd(r.finalAmountUsd)}</strong>
                    </div>
                    ${r.appliedBenefitNote ? `<div style="font-size:11px;color:var(--teal-dark);margin-bottom:6px;">✓ ${esc(r.appliedBenefitNote)}</div>` : ''}
                    ${r.cancelNote ? `<div style="font-size:11px;color:var(--red);margin-bottom:6px;">${esc(r.cancelNote)}</div>` : ''}
                    ${
                      canCancel
                        ? `<div class="btn-row">
                            ${r.status === 'pending' ? `<button type="button" class="btn btn-teal btn-sm" data-pk-action="approve-pending" data-id="${esc(r.id)}">Simular Pago Aprobado</button>` : '<span></span>'}
                            <button type="button" class="btn btn-soft-red btn-sm" data-pk-action="cancel-res" data-id="${esc(r.id)}">Cancelar Reserva</button>
                           </div>`
                        : ''
                    }
                  </div>`;
              })
              .join('')
      }`;
  }

  function renderSubscriptions(container, user) {
    const latest = user ? getLatestSubscriptionForUser(user.id) : null;
    const latestPlan = latest ? state.plans.find((p) => p.id === latest.planId) : null;

    container.innerHTML = `
      <div class="card card-dark">
        <div class="kv-row" style="margin-bottom:6px;">
          <span style="font-size:11px;font-weight:700;color:#99f6e4;">TU SUSCRIPCIÓN ANUAL</span>
          ${
            latest
              ? latest.status === 'active'
                ? '<span class="badge badge-green">Vigente</span>'
                : latest.status === 'expired'
                  ? '<span class="badge badge-red">Vencida</span>'
                  : '<span class="badge badge-amber">' + esc(latest.status) + '</span>'
              : '<span class="badge badge-neutral">Sin plan</span>'
          }
        </div>
        ${
          latest && latestPlan
            ? `
              <h3 style="margin:0 0 4px;font-size:17px;">${esc(latestPlan.name)}</h3>
              <p style="margin:0 0 8px;font-size:12px;color:#cbd5e1;">Vigencia: ${esc(latest.startDate)} → ${esc(latest.endDate)} · Pago simulado: ${esc(latest.simulatedPaymentId)}</p>
              <p style="margin:0 0 10px;font-size:12px;color:#e2e8f0;">${esc(latestPlan.benefitSummary)}</p>
              ${
                latestPlan.includedStaysPerMonth > 0
                  ? `<div style="font-size:11.5px;color:#99f6e4;margin-bottom:8px;">Estadías incluidas usadas este mes: <strong>${latest.staysUsedThisMonth || 0} / ${latestPlan.includedStaysPerMonth}</strong></div>`
                  : ''
              }
              <div class="btn-row">
                ${
                  latest.status !== 'active'
                    ? `<button type="button" class="btn btn-teal btn-sm" data-pk-subscribe="${esc(latestPlan.id)}" data-outcome="approved">Renovar Plan (${fmtUsd(latestPlan.annualPriceUsd)})</button>`
                    : `<button type="button" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25);" data-pk-action="toggle-autorenew" data-id="${esc(latest.id)}">${latest.autoRenew ? 'Desactivar auto-renov.' : 'Activar auto-renov.'}</button>`
                }
                <button type="button" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25);" data-pk-action="simulate-expire-sub" data-id="${esc(latest.id)}">Simular vencimiento</button>
              </div>`
            : `<p style="margin:0;font-size:13px;color:#cbd5e1;">No tienes una suscripción anual activa. Elige un plan abajo para obtener descuentos o estadías incluidas en aliados participantes.</p>`
        }
      </div>

      <div class="section-label">Planes Anuales Configurables (Pago Simulado)</div>
      <p class="pk-policy-note" style="margin:-2px 2px 10px;">El precio de la suscripción se cobra por separado del uso de estacionamiento. Ningún plan equivale automáticamente a acceso gratuito ilimitado.</p>
      ${state.plans
        .filter((p) => p.active)
        .map((plan) => {
          const isCurrent = latest && latest.status === 'active' && latest.planId === plan.id;
          return `
            <div class="card">
              <div class="kv-row" style="align-items:flex-start;margin-bottom:6px;">
                <div>
                  <h3 class="card-title">${esc(plan.name)}</h3>
                  <p class="card-subtitle">Aliados incluidos: ${esc(plan.applicableAllyIds.join(', '))}</p>
                </div>
                <div style="text-align:right;">
                  <div class="mono" style="font-size:18px;font-weight:800;color:var(--primary);">${fmtUsd(plan.annualPriceUsd)}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);">/año (simulado)</div>
                </div>
              </div>
              <p style="font-size:12.5px;color:var(--text-secondary);margin:6px 0 8px;">${esc(plan.benefitSummary)}</p>
              <div class="pk-vehicle-tags" style="margin-bottom:10px;">
                <span class="badge badge-teal">${plan.discountPct}% dto.</span>
                <span class="badge badge-blue">Prioridad ${plan.priorityBookingHours}h</span>
                ${plan.includedStaysPerMonth > 0 ? `<span class="badge badge-amber">${plan.includedStaysPerMonth} estadías / ${plan.includedHoursPerStay}h incl.</span>` : '<span class="badge badge-neutral">Solo descuento</span>'}
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-teal btn-sm" data-pk-subscribe="${esc(plan.id)}" data-outcome="approved" ${isCurrent ? 'disabled' : ''}>
                  ${isCurrent ? 'Plan Activo' : 'Activar (Simulado)'}
                </button>
                <button type="button" class="btn btn-outline btn-sm" data-pk-subscribe="${esc(plan.id)}" data-outcome="rejected">
                  Probar Rechazo
                </button>
              </div>
            </div>`;
        })
        .join('')}`;
  }

  function renderAllyPanel(container, user) {
    const allowedLots = state.lots.filter((l) => canAccessAllyLot(user, l));
    if (allowedLots.length === 0) {
      container.innerHTML = `<div class="empty-state">No tienes estacionamientos asignados como aliado.</div>`;
      return;
    }
    const activeLot = allowedLots.find((l) => l.id === ui.allyLotId) || allowedLots[0];
    ui.allyLotId = activeLot.id;
    const lotReservations = state.reservations.filter((r) => r.lotId === activeLot.id);
    const lotBlocks = state.blocks.filter((b) => b.lotId === activeLot.id);

    container.innerHTML = `
      <div class="pk-demo-banner">
        <span>⚠️ Permisos aplicados localmente en cliente (prototipo sin backend seguro).</span>
      </div>

      <div class="field">
        <label for="pkAllyLotSel">Estacionamiento autorizado (${allowedLots.length})</label>
        <select class="input" id="pkAllyLotSel">
          ${allowedLots.map((l) => `<option value="${esc(l.id)}" ${l.id === activeLot.id ? 'selected' : ''}>${esc(l.name)} (${esc(l.allyId)})</option>`).join('')}
        </select>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Datos y tarifas</h3>
          ${getLotStatusBadge(activeLot)}
        </div>
        <div class="pk-interval-grid">
          <div class="field">
            <label for="pkAllyOpen">Apertura</label>
            <input type="time" class="input mono" id="pkAllyOpen" value="${esc(activeLot.openTime)}" />
          </div>
          <div class="field">
            <label for="pkAllyClose">Cierre</label>
            <input type="time" class="input mono" id="pkAllyClose" value="${esc(activeLot.closeTime)}" />
          </div>
          <div class="field">
            <label for="pkAllyHourly">Tarifa hora ($)</label>
            <input type="number" step="0.25" min="0.5" class="input mono" id="pkAllyHourly" value="${activeLot.hourlyRateUsd}" />
          </div>
          <div class="field">
            <label for="pkAllyDaily">Tope diario ($)</label>
            <input type="number" step="0.5" min="1" class="input mono" id="pkAllyDaily" value="${activeLot.dailyRateUsd}" />
          </div>
        </div>
        <button type="button" class="btn btn-teal btn-sm" data-pk-action="ally-save-lot" data-id="${esc(activeLot.id)}">Guardar horarios y tarifas</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Puestos individuales (${activeLot.spots.length})</h3>
        </div>
        <div class="pk-ally-spots">
          ${activeLot.spots
            .map(
              (s) => `
              <div class="pk-ally-spot-row">
                <div>
                  <strong class="mono">${esc(s.code)}</strong>
                  <span style="font-size:11.5px;color:var(--text-muted);"> · ${esc(s.level)} (${VEHICLE_TYPES[s.vehicleType]?.label || s.vehicleType})</span>
                </div>
                <select class="input pk-spot-status-sel" data-lot-id="${esc(activeLot.id)}" data-spot-id="${esc(s.id)}">
                  <option value="available" ${s.status === 'available' ? 'selected' : ''}>Disponible</option>
                  <option value="occupied" ${s.status === 'occupied' ? 'selected' : ''}>Ocupado ahora</option>
                  <option value="out_of_service" ${s.status === 'out_of_service' ? 'selected' : ''}>Fuera de serv.</option>
                </select>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:8px;">Bloqueos y mantenimiento (${lotBlocks.length})</h3>
        <div class="pk-interval-grid">
          <div class="field">
            <label for="pkBlkSpot">Alcance</label>
            <select class="input" id="pkBlkSpot">
              <option value="">Todo el estacionamiento</option>
              ${activeLot.spots.map((s) => `<option value="${esc(s.id)}">Puesto ${esc(s.code)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="pkBlkReason">Motivo</label>
            <input type="text" class="input" id="pkBlkReason" placeholder="Ej: Limpieza o reparación" />
          </div>
          <div class="field">
            <label for="pkBlkStart">Desde</label>
            <input type="datetime-local" class="input mono" id="pkBlkStart" value="${createRelativeIso(1, 8, 0)}" />
          </div>
          <div class="field">
            <label for="pkBlkEnd">Hasta</label>
            <input type="datetime-local" class="input mono" id="pkBlkEnd" value="${createRelativeIso(1, 11, 0)}" />
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-pk-action="ally-add-block" data-id="${esc(activeLot.id)}">+ Registrar bloqueo</button>
        <div style="margin-top:10px;">
          ${lotBlocks
            .map(
              (b) => `
              <div class="kv-row" style="font-size:11.5px;padding:6px 0;border-bottom:1px solid var(--border);">
                <span><strong>${b.spotId ? esc(activeLot.spots.find((s) => s.id === b.spotId)?.code || b.spotId) : 'TODO'}</strong> · ${esc(b.reason)}<br/><span class="mono" style="color:var(--text-muted);">${fmtDateTime(b.start)} – ${fmtDateTime(b.end)}</span></span>
                <button type="button" class="copy-chip" style="color:var(--red);background:var(--red-bg);" data-pk-action="ally-del-block" data-id="${esc(b.id)}">Quitar</button>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="section-label">Reservas del estacionamiento (${lotReservations.length})</div>
      ${
        lotReservations.length === 0
          ? `<div class="empty-state">Sin reservas registradas para este estacionamiento.</div>`
          : lotReservations
              .map(
                (r) => `
                <div class="list-item">
                  <div class="kv-row" style="margin-bottom:4px;">
                    <strong class="mono">${esc(r.id)} · ${esc(r.spotCode)}</strong>
                    ${getReservationBadge(r.status)}
                  </div>
                  <div style="font-size:12px;">${esc(r.userName)} · Placa <strong class="mono">${esc(r.vehiclePlate)}</strong></div>
                  <div class="kv-row" style="font-size:11.5px;color:var(--text-secondary);margin-top:4px;">
                    <span>${fmtDateTime(r.start)} – ${fmtDateTime(r.end)}</span>
                    <span>${getPaymentBadge(r.paymentStatus)} <strong class="mono">${fmtUsd(r.finalAmountUsd)}</strong></span>
                  </div>
                </div>`
              )
              .join('')
      }`;
  }

  function renderAdminPanel(container) {
    const sections = [
      { id: 'lots', label: `Aliados (${state.lots.length})` },
      { id: 'plans', label: `Planes (${state.plans.length})` },
      { id: 'reservations', label: `Reservas (${state.reservations.length})` },
      { id: 'incidents', label: `Incidencias (${state.incidents.length})` }
    ];

    let bodyHtml = '';
    if (ui.adminSection === 'lots') {
      bodyHtml = state.lots
        .map(
          (lot) => `
          <div class="card">
            <div class="kv-row" style="align-items:flex-start;margin-bottom:6px;">
              <div>
                <h3 class="card-title">${esc(lot.name)}</h3>
                <p class="card-subtitle">${esc(lot.allyId)} · ${esc(lot.zone)} · ${lot.spots.length} puestos</p>
              </div>
              ${getLotStatusBadge(lot)}
            </div>
            <div class="btn-row">
              ${
                lot.approvalStatus !== 'approved'
                  ? `<button type="button" class="btn btn-teal btn-sm" data-pk-admin-lot="${esc(lot.id)}" data-op="approve">✓ Aprobar y activar</button>`
                  : lot.operationalStatus === 'active'
                    ? `<button type="button" class="btn btn-soft-red btn-sm" data-pk-admin-lot="${esc(lot.id)}" data-op="suspend">Suspender</button>`
                    : `<button type="button" class="btn btn-teal btn-sm" data-pk-admin-lot="${esc(lot.id)}" data-op="activate">Reactivar</button>`
              }
              <button type="button" class="btn btn-outline btn-sm" data-pk-admin-open-ally="${esc(lot.id)}">Gestionar puestos</button>
            </div>
          </div>`
        )
        .join('');
    } else if (ui.adminSection === 'plans') {
      bodyHtml = state.plans
        .map(
          (p) => `
          <div class="card">
            <div class="kv-row" style="margin-bottom:6px;">
              <h3 class="card-title">${esc(p.name)}</h3>
              <span class="badge ${p.active ? 'badge-teal' : 'badge-neutral'}">${p.active ? 'Activo' : 'Pausado'}</span>
            </div>
            <p style="font-size:12px;color:var(--text-secondary);margin:0 0 8px;">${esc(p.benefitSummary)}</p>
            <div class="pk-interval-grid">
              <div class="field"><label>Precio anual ($)</label><input type="number" class="input mono" data-plan-field="annualPriceUsd" data-plan-id="${esc(p.id)}" value="${p.annualPriceUsd}" /></div>
              <div class="field"><label>Descuento (%)</label><input type="number" min="0" max="100" class="input mono" data-plan-field="discountPct" data-plan-id="${esc(p.id)}" value="${p.discountPct}" /></div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-pk-action="toggle-plan" data-id="${esc(p.id)}">${p.active ? 'Pausar plan' : 'Activar plan'}</button>
          </div>`
        )
        .join('');
    } else if (ui.adminSection === 'reservations') {
      bodyHtml = state.reservations
        .map((r) => {
          const lot = state.lots.find((l) => l.id === r.lotId);
          return `
            <div class="list-item">
              <div class="kv-row">
                <strong class="mono">${esc(r.id)} · ${esc(r.spotCode)}</strong>
                ${getReservationBadge(r.status)}
              </div>
              <div style="font-size:12px;margin:4px 0;">${esc(lot ? lot.name : r.lotId)} · ${esc(r.userName)}</div>
              <div class="kv-row" style="font-size:11.5px;color:var(--text-secondary);">
                <span>${fmtDateTime(r.start)}</span>
                <span>${getPaymentBadge(r.paymentStatus)} <strong class="mono">${fmtUsd(r.finalAmountUsd)}</strong></span>
              </div>
            </div>`;
        })
        .join('');
    } else {
      bodyHtml = state.incidents
        .map(
          (inc) => `
          <div class="list-item">
            <div class="kv-row" style="margin-bottom:4px;">
              <strong class="mono">${esc(inc.id)} · ${esc(inc.lotId)}</strong>
              <span class="badge ${inc.status === 'open' ? 'badge-amber' : 'badge-green'}">${inc.status === 'open' ? 'Abierta' : 'Resuelta'}</span>
            </div>
            <p style="margin:0 0 6px;font-size:12.5px;">${esc(inc.message)}</p>
            ${inc.status === 'open' ? `<button type="button" class="btn btn-outline btn-sm" data-pk-action="resolve-incident" data-id="${esc(inc.id)}">Marcar resuelta</button>` : ''}
          </div>`
        )
        .join('');
    }

    container.innerHTML = `
      <div class="pk-demo-banner">
        <span>🛡️ Supervisión administrativa local (estacionamientos y suscripciones simuladas).</span>
      </div>
      <div class="filter-pills">
        ${sections.map((s) => `<button type="button" class="filter-pill ${ui.adminSection === s.id ? 'active' : ''}" data-pk-admin-sec="${s.id}">${esc(s.label)}</button>`).join('')}
      </div>
      ${bodyHtml}`;
  }

  function render() {
    const root = document.getElementById('parkingContent');
    const subtabsEl = document.getElementById('parkingSubtabs');
    if (!root || !subtabsEl) return;

    try {
      const user = getCurrentUser();
      const canAlly = Boolean(user && (user.role === 'ally' || user.role === 'admin'));
      const canAdmin = Boolean(user && user.role === 'admin');

      const tabs = [
        { id: 'explore', label: 'Explorar' },
        { id: 'reservations', label: 'Reservas' },
        { id: 'subscriptions', label: 'Suscripción' }
      ];
      if (canAlly) tabs.push({ id: 'ally', label: 'Aliado' });
      if (canAdmin) tabs.push({ id: 'admin', label: 'Admin' });

      if (!tabs.some((t) => t.id === ui.activeTab)) {
        ui.activeTab = 'explore';
      }

      subtabsEl.style.gridTemplateColumns = `repeat(${tabs.length}, 1fr)`;
      subtabsEl.innerHTML = tabs
        .map(
          (t) =>
            `<button type="button" class="subtab ${ui.activeTab === t.id ? 'active' : ''}" data-pk-tab="${t.id}">${esc(t.label)}</button>`
        )
        .join('');

      if (ui.activeTab === 'explore') renderExplore(root, user);
      else if (ui.activeTab === 'reservations') renderReservations(root, user);
      else if (ui.activeTab === 'subscriptions') renderSubscriptions(root, user);
      else if (ui.activeTab === 'ally' && canAlly) renderAllyPanel(root, user);
      else if (ui.activeTab === 'admin' && canAdmin) renderAdminPanel(root);
    } catch (err) {
      console.error('Error en módulo Estacionamientos:', err);
      root.innerHTML = `
        <div class="card">
          <h3 class="card-title">No se pudo cargar el módulo de Estacionamientos</h3>
          <p class="card-subtitle" style="margin:6px 0 12px;">El módulo de Taxi continúa funcionando con normalidad.</p>
          <button type="button" class="btn btn-outline btn-sm" data-pk-action="reset-parking">Restaurar datos demo de Estacionamientos</button>
        </div>`;
    }
  }

  // ================= EVENT DELEGATION (SCOPED TO #moduleParking) =================
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t.closest('#moduleParking')) return;

    const tabBtn = t.closest('[data-pk-tab]');
    if (tabBtn) {
      ui.activeTab = tabBtn.dataset.pkTab;
      ui.lastConfirmation = null;
      render();
      return;
    }

    const selectLot = t.closest('[data-pk-select-lot]');
    if (selectLot) {
      ui.selectedLotId = selectLot.dataset.pkSelectLot;
      ui.selectedSpotId = null;
      const lot = state.lots.find((l) => l.id === ui.selectedLotId);
      if (lot && !lot.vehicleTypes.includes(ui.bookingVehicleType)) {
        ui.bookingVehicleType = lot.vehicleTypes[0] || 'sedan';
      }
      render();
      return;
    }

    const pickSpot = t.closest('[data-pk-pick-spot]');
    if (pickSpot) {
      ui.selectedSpotId = pickSpot.dataset.pkPickSpot;
      render();
      return;
    }

    if (t.id === 'pkBtnConfirmBooking') {
      const user = getCurrentUser();
      const res = createReservation({
        lotId: ui.selectedLotId,
        spotId: ui.selectedSpotId,
        start: ui.intervalStart,
        end: ui.intervalEnd,
        vehiclePlate: ui.bookingPlate,
        vehicleType: ui.bookingVehicleType,
        paymentOutcome: ui.bookingPaymentOutcome,
        method: ui.bookingMethod,
        user
      });
      if (!res.ok) {
        showToast(res.error, res.paymentRejected ? 'red' : 'amber');
        render();
        return;
      }
      ui.lastConfirmation = res.reservation;
      ui.selectedSpotId = null;
      ui.bookingPlate = '';
      showToast(`Reserva ${res.reservation.id} registrada (${res.paymentStatus}).`, res.paymentStatus === 'approved' ? 'green' : 'amber');
      render();
      return;
    }

    const subBtn = t.closest('[data-pk-subscribe]');
    if (subBtn) {
      const user = getCurrentUser();
      const result = subscribeToPlan(subBtn.dataset.pkSubscribe, user, subBtn.dataset.outcome || 'approved');
      if (!result.ok) {
        showToast(result.error, 'red');
      } else {
        showToast(`Suscripción ${result.plan.name} activada (simulada).`, 'green');
      }
      render();
      return;
    }

    const adminSec = t.closest('[data-pk-admin-sec]');
    if (adminSec) {
      ui.adminSection = adminSec.dataset.pkAdminSec;
      render();
      return;
    }

    const adminLotBtn = t.closest('[data-pk-admin-lot]');
    if (adminLotBtn) {
      const user = getCurrentUser();
      const op = adminLotBtn.dataset.op;
      const update =
        op === 'approve'
          ? { approvalStatus: 'approved', operationalStatus: 'active' }
          : op === 'suspend'
            ? { operationalStatus: 'suspended' }
            : { operationalStatus: 'active' };
      const r = updateLotApproval(adminLotBtn.dataset.pkAdminLot, update, user);
      showToast(r.ok ? 'Estado del estacionamiento actualizado.' : r.error, r.ok ? 'green' : 'red');
      render();
      return;
    }

    const openAlly = t.closest('[data-pk-admin-open-ally]');
    if (openAlly) {
      ui.allyLotId = openAlly.dataset.pkAdminOpenAlly;
      ui.activeTab = 'ally';
      render();
      return;
    }

    const actBtn = t.closest('[data-pk-action]');
    if (actBtn) {
      const act = actBtn.dataset.pkAction;
      const id = actBtn.dataset.id;
      const user = getCurrentUser();

      if (act === 'back-catalog' || act === 'close-confirm') {
        ui.selectedLotId = null;
        ui.selectedSpotId = null;
        ui.lastConfirmation = null;
        render();
      } else if (act === 'clear-filters') {
        ui.searchQuery = '';
        ui.filterVehicle = 'all';
        ui.filterMaxDaily = '';
        ui.filterOnlyAvailable = false;
        ui.filterOpenInInterval = false;
        render();
      } else if (act === 'cancel-res') {
        const res = cancelReservation(id, user);
        showToast(res.ok ? res.reservation.cancelNote : res.error, res.ok ? 'amber' : 'red');
        render();
      } else if (act === 'approve-pending') {
        const r = state.reservations.find((x) => x.id === id);
        if (r && user && (r.userId === user.id || user.role === 'admin')) {
          r.status = 'confirmed';
          r.paymentStatus = 'approved';
          const pay = state.payments.find((p) => p.id === r.paymentId);
          if (pay) pay.status = 'approved';
          saveState();
          showToast(`Pago simulado de ${r.id} aprobado.`, 'green');
          render();
        }
      } else if (act === 'toggle-autorenew') {
        const s = state.subscriptions.find((x) => x.id === id && user && x.userId === user.id);
        if (s) {
          s.autoRenew = !s.autoRenew;
          saveState();
          showToast(`Auto-renovación simulada ${s.autoRenew ? 'activada' : 'desactivada'}.`, 'amber');
          render();
        }
      } else if (act === 'simulate-expire-sub') {
        const s = state.subscriptions.find((x) => x.id === id && user && x.userId === user.id);
        if (s) {
          s.status = 'expired';
          const y = new Date();
          y.setDate(y.getDate() - 1);
          s.endDate = toLocalDateInput(y);
          saveState();
          showToast('Suscripción marcada como vencida (prueba).', 'amber');
          render();
        }
      } else if (act === 'ally-save-lot') {
        const lot = state.lots.find((l) => l.id === id);
        if (canAccessAllyLot(user, lot)) {
          lot.openTime = document.getElementById('pkAllyOpen')?.value || lot.openTime;
          lot.closeTime = document.getElementById('pkAllyClose')?.value || lot.closeTime;
          const h = Number(document.getElementById('pkAllyHourly')?.value);
          const d = Number(document.getElementById('pkAllyDaily')?.value);
          if (h > 0) lot.hourlyRateUsd = round2(h);
          if (d > 0) lot.dailyRateUsd = round2(d);
          saveState();
          showToast('Horarios y tarifas actualizados.', 'green');
          render();
        }
      } else if (act === 'ally-add-block') {
        const r = addBlock(
          {
            lotId: id,
            spotId: document.getElementById('pkBlkSpot')?.value || null,
            start: document.getElementById('pkBlkStart')?.value,
            end: document.getElementById('pkBlkEnd')?.value,
            reason: document.getElementById('pkBlkReason')?.value
          },
          user
        );
        showToast(r.ok ? `Bloqueo ${r.block.id} registrado.` : r.error, r.ok ? 'amber' : 'red');
        render();
      } else if (act === 'ally-del-block') {
        const bIdx = state.blocks.findIndex((b) => b.id === id);
        if (bIdx >= 0) {
          const lot = state.lots.find((l) => l.id === state.blocks[bIdx].lotId);
          if (canAccessAllyLot(user, lot)) {
            state.blocks.splice(bIdx, 1);
            saveState();
            showToast('Bloqueo eliminado.', 'green');
            render();
          }
        }
      } else if (act === 'toggle-plan' && user && user.role === 'admin') {
        const p = state.plans.find((x) => x.id === id);
        if (p) {
          p.active = !p.active;
          saveState();
          render();
        }
      } else if (act === 'resolve-incident' && user && user.role === 'admin') {
        const inc = state.incidents.find((x) => x.id === id);
        if (inc) {
          inc.status = 'resolved';
          saveState();
          showToast(`Incidencia ${inc.id} resuelta.`, 'green');
          render();
        }
      } else if (act === 'reset-parking') {
        state = createInitialParkingState();
        ui.selectedLotId = null;
        ui.selectedSpotId = null;
        ui.lastConfirmation = null;
        saveState();
        render();
      }
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.closest('#moduleParking')) return;
    if (t.id === 'pkSearchInput') {
      ui.searchQuery = t.value;
      render();
      const inp = document.getElementById('pkSearchInput');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    } else if (t.id === 'pkFilterMaxDaily') {
      ui.filterMaxDaily = t.value;
      render();
    } else if (t.id === 'pkPlateInput') {
      ui.bookingPlate = t.value.toUpperCase();
    } else if (t.dataset.planField && t.dataset.planId) {
      const user = getCurrentUser();
      if (!user || user.role !== 'admin') return;
      const p = state.plans.find((x) => x.id === t.dataset.planId);
      const val = Number(t.value);
      if (p && val >= 0) {
        p[t.dataset.planField] = round2(val);
        saveState();
      }
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.closest('#moduleParking')) return;
    if (t.id === 'pkCatStart' || t.id === 'pkStartInput') {
      ui.intervalStart = t.value;
      render();
    } else if (t.id === 'pkCatEnd' || t.id === 'pkEndInput') {
      ui.intervalEnd = t.value;
      render();
    } else if (t.id === 'pkFilterVehicle') {
      ui.filterVehicle = t.value;
      render();
    } else if (t.id === 'pkFilterAvail') {
      ui.filterOnlyAvailable = t.checked;
      render();
    } else if (t.id === 'pkFilterOpen') {
      ui.filterOpenInInterval = t.checked;
      render();
    } else if (t.id === 'pkVehicleSelect') {
      ui.bookingVehicleType = t.value;
    } else if (t.id === 'pkPayOutcome') {
      ui.bookingPaymentOutcome = t.value;
    } else if (t.id === 'pkAllyLotSel') {
      ui.allyLotId = t.value;
      render();
    } else if (t.classList.contains('pk-spot-status-sel')) {
      const r = updateSpotStatus(t.dataset.lotId, t.dataset.spotId, t.value, getCurrentUser());
      showToast(r.ok ? `Estado de puesto actualizado.` : r.error, r.ok ? 'green' : 'red');
      render();
    }
  });

  return {
    refresh: render,
    hasInProgressDraft: () => ({
      hasWarning: Boolean(ui.selectedLotId && ui.selectedSpotId && !ui.lastConfirmation),
      reason: 'Tienes un puesto seleccionado sin confirmar. Si regresas a Servicios perderás la selección actual.'
    }),
    resetDemo: () => {
      state = createInitialParkingState();
      ui.selectedLotId = null;
      ui.selectedSpotId = null;
      ui.lastConfirmation = null;
      saveState();
      render();
    },
    getSummary: () => {
      const activeLots = state.lots.filter(isLotReservable);
      const totalAvailableNow = activeLots.reduce(
        (acc, lot) => acc + lot.spots.filter((s) => s.status === 'available').length,
        0
      );
      return {
        operationalLots: activeLots.length,
        totalAvailableNow
      };
    },
    // Pure helpers exposed for automated verification tests
    _internal: {
      intervalsOverlap,
      isLotReservable,
      isWithinOperatingHours,
      getSpotAvailability,
      calculateParkingPrice,
      createReservation,
      cancelReservation,
      subscribeToPlan,
      updateSpotStatus,
      addBlock,
      updateLotApproval,
      getState: () => state,
      setState: (s) => { state = s; }
    }
  };
})();
