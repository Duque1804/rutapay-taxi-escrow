window.RUTAPAY_PARKING_DATA = (function () {
  const VEHICLE_TYPES = {
    sedan: { id: 'sedan', label: 'Sedán', icon: '🚗' },
    suv: { id: 'suv', label: 'SUV / 4x4', icon: '🚙' },
    pickup: { id: 'pickup', label: 'Pickup', icon: '🛻' },
    moto: { id: 'moto', label: 'Moto', icon: '🏍️' }
  };

  const CANCELLATION_POLICY = {
    freeCancelHoursBefore: 2,
    lateCancelRefundPct: 70,
    noShowGraceMinutes: 30,
    summary:
      'Cancelación gratuita hasta 2 horas antes de la entrada. Cancelaciones tardías reembolsan 70% (simulado). La reserva expira 30 min después de la hora de entrada si no se registra llegada.'
  };

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function toLocalDateInput(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function createRelativeIso(dayOffset, hour, minute = 0) {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, minute, 0, 0);
    return `${toLocalDateInput(d)}T${pad(hour)}:${pad(minute)}`;
  }

  function createInitialParkingState() {
    const todayStr = toLocalDateInput(new Date());
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = toLocalDateInput(tomorrow);

    const lastYear = new Date();
    lastYear.setFullYear(lastYear.getFullYear() - 1);
    const expiredDate = new Date();
    expiredDate.setDate(expiredDate.getDate() - 5);

    return {
      isDemoData: true,
      exchangeRateBs: 52.40,
      lots: [
        {
          id: 'PK-001',
          allyId: 'ALLY-01',
          allyName: 'Parking Centro C.A.',
          name: 'Estacionamiento Altamira Plaza (Demo)',
          zone: 'Chacao',
          address: 'Av. Luis Roche, Torre Altamira Norte',
          landmark: 'Plaza Altamira · Estación Metro Altamira',
          coords: { x: 222, y: 48, lat: 10.4968, lng: -66.8492 },
          description: 'Estacionamiento techado con vigilancia referencial 24h y acceso rápido desde la Av. Luis Roche. Datos de demostración.',
          accentColor: '#0f4c5c',
          openTime: '06:00',
          closeTime: '23:00',
          closedDays: [], // 0=Dom..6=Sab
          vehicleTypes: ['sedan', 'suv', 'moto'],
          hourlyRateUsd: 2.50,
          dailyRateUsd: 12.00,
          allowSpotSelection: true,
          approvalStatus: 'approved',      // pending | approved | rejected
          operationalStatus: 'active',     // active | inactive | suspended
          subscriptionDiscountAllowed: true,
          spots: [
            { id: 'PK-001-A01', code: 'A-01', level: 'Nivel 1 · Techado', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-001-A02', code: 'A-02', level: 'Nivel 1 · Techado', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-001-A03', code: 'A-03', level: 'Nivel 1 · Techado', vehicleType: 'suv', status: 'occupied' },
            { id: 'PK-001-A04', code: 'A-04', level: 'Nivel 1 · Techado', vehicleType: 'suv', status: 'available' },
            { id: 'PK-001-B01', code: 'B-01', level: 'Nivel 2', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-001-B02', code: 'B-02', level: 'Nivel 2', vehicleType: 'suv', status: 'available' },
            { id: 'PK-001-B03', code: 'B-03', level: 'Nivel 2', vehicleType: 'sedan', status: 'out_of_service' },
            { id: 'PK-001-M01', code: 'M-01', level: 'Zona Motos', vehicleType: 'moto', status: 'available' }
          ]
        },
        {
          id: 'PK-002',
          allyId: 'ALLY-02',
          allyName: 'Estacionamientos Este S.A.',
          name: 'Parking Tolón Las Mercedes (Demo)',
          zone: 'Baruta',
          address: 'Calle París con Av. Principal de Las Mercedes',
          landmark: 'CC Tolón · Zona Financiera Las Mercedes',
          coords: { x: 238, y: 88, lat: 10.4804, lng: -66.8598 },
          description: 'Sótano iluminado ideal para diligencias, oficinas y estadías nocturnas en Las Mercedes. Datos de demostración.',
          accentColor: '#0d9488',
          openTime: '07:00',
          closeTime: '23:59',
          closedDays: [],
          vehicleTypes: ['sedan', 'suv', 'pickup'],
          hourlyRateUsd: 3.00,
          dailyRateUsd: 15.00,
          allowSpotSelection: true,
          approvalStatus: 'approved',
          operationalStatus: 'active',
          subscriptionDiscountAllowed: true,
          spots: [
            { id: 'PK-002-C01', code: 'C-01', level: 'Sótano 1', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-002-C02', code: 'C-02', level: 'Sótano 1', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-002-C03', code: 'C-03', level: 'Sótano 1', vehicleType: 'suv', status: 'available' },
            { id: 'PK-002-C04', code: 'C-04', level: 'Sótano 1', vehicleType: 'suv', status: 'occupied' },
            { id: 'PK-002-D01', code: 'D-01', level: 'Sótano 2', vehicleType: 'pickup', status: 'available' },
            { id: 'PK-002-D02', code: 'D-02', level: 'Sótano 2', vehicleType: 'sedan', status: 'available' }
          ]
        },
        {
          id: 'PK-003',
          allyId: 'ALLY-01',
          allyName: 'Parking Centro C.A.',
          name: 'Garaje Sabana Grande Norte (Demo)',
          zone: 'Libertador',
          address: 'Calle Villaflor, Boulevard Sabana Grande',
          landmark: 'Plaza Venezuela · Torre Previsora',
          coords: { x: 150, y: 60, lat: 10.4945, lng: -66.8781 },
          description: 'Alternativa económica con tarifas diarias competitivas y zona exclusiva para motocicletas. Cerrado domingos. Datos de demostración.',
          accentColor: '#1e3a5f',
          openTime: '06:30',
          closeTime: '21:00',
          closedDays: [0], // Domingo cerrado
          vehicleTypes: ['sedan', 'moto'],
          hourlyRateUsd: 1.75,
          dailyRateUsd: 8.00,
          allowSpotSelection: true,
          approvalStatus: 'approved',
          operationalStatus: 'active',
          subscriptionDiscountAllowed: true,
          spots: [
            { id: 'PK-003-S01', code: 'S-01', level: 'Planta Baja', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-003-S02', code: 'S-02', level: 'Planta Baja', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-003-S03', code: 'S-03', level: 'Planta Baja', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-003-S04', code: 'S-04', level: 'Planta Baja', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-003-M01', code: 'M-01', level: 'Área Motos', vehicleType: 'moto', status: 'available' },
            { id: 'PK-003-M02', code: 'M-02', level: 'Área Motos', vehicleType: 'moto', status: 'out_of_service' }
          ]
        },
        {
          id: 'PK-004',
          allyId: 'ALLY-02',
          allyName: 'Estacionamientos Este S.A.',
          name: 'Estacionamiento CCCT Nivel C2 (Demo)',
          zone: 'Chacao',
          address: 'Av. La Estancia, Chuao',
          landmark: 'CCCT · Torre Principal',
          coords: { x: 204, y: 74, lat: 10.4856, lng: -66.8543 },
          description: 'Solicitud de aliado en revisión administrativa. No reservable hasta ser aprobado y activado.',
          accentColor: '#334155',
          openTime: '06:00',
          closeTime: '22:00',
          closedDays: [],
          vehicleTypes: ['sedan', 'suv'],
          hourlyRateUsd: 2.75,
          dailyRateUsd: 13.00,
          allowSpotSelection: true,
          approvalStatus: 'pending',
          operationalStatus: 'inactive',
          subscriptionDiscountAllowed: true,
          spots: [
            { id: 'PK-004-E01', code: 'E-01', level: 'Nivel C2', vehicleType: 'sedan', status: 'available' },
            { id: 'PK-004-E02', code: 'E-02', level: 'Nivel C2', vehicleType: 'suv', status: 'available' }
          ]
        },
        {
          id: 'PK-005',
          allyId: 'ALLY-01',
          allyName: 'Parking Centro C.A.',
          name: 'Parking El Paraíso Sur (Demo)',
          zone: 'Libertador',
          address: 'Av. Páez, Frente a Multiplaza',
          landmark: 'Multiplaza El Paraíso',
          coords: { x: 96, y: 78, lat: 10.4869, lng: -66.9355 },
          description: 'Temporalmente suspendido por actualización de señalización y barreras. No admite nuevas reservas.',
          accentColor: '#64748b',
          openTime: '07:00',
          closeTime: '20:00',
          closedDays: [],
          vehicleTypes: ['sedan', 'suv'],
          hourlyRateUsd: 1.50,
          dailyRateUsd: 7.50,
          allowSpotSelection: false,
          approvalStatus: 'approved',
          operationalStatus: 'suspended',
          subscriptionDiscountAllowed: false,
          spots: [
            { id: 'PK-005-P01', code: 'P-01', level: 'Planta Baja', vehicleType: 'sedan', status: 'out_of_service' }
          ]
        }
      ],
      blocks: [
        {
          id: 'BLK-501',
          lotId: 'PK-001',
          spotId: 'PK-001-A02',
          start: createRelativeIso(1, 8, 0),
          end: createRelativeIso(1, 12, 0),
          reason: 'Mantenimiento de luminaria y demarcación (demo)',
          createdBy: 'USR-ALLY-01'
        }
      ],
      plans: [
        {
          id: 'PLAN-AHORRO',
          name: 'RutaPay Ahorro Anual',
          annualPriceUsd: 49.00,
          durationDays: 365,
          active: true,
          discountPct: 20,
          includedStaysPerMonth: 0,
          includedHoursPerStay: 0,
          priorityBookingHours: 24,
          applicableAllyIds: ['ALLY-01', 'ALLY-02'],
          benefitSummary: '20% de descuento en tarifas diarias y por hora en aliados participantes. No incluye estacionamiento gratuito ilimitado.',
          autoRenewDefault: false
        },
        {
          id: 'PLAN-EJECUTIVO',
          name: 'RutaPay Ejecutivo Anual',
          annualPriceUsd: 119.00,
          durationDays: 365,
          active: true,
          discountPct: 15,
          includedStaysPerMonth: 4,
          includedHoursPerStay: 6,
          priorityBookingHours: 72,
          applicableAllyIds: ['ALLY-01'],
          benefitSummary: 'Hasta 4 estadías/mes con las primeras 6 horas incluidas (solo Parking Centro C.A.) y 15% de dto. en horas extra.',
          autoRenewDefault: true
        },
        {
          id: 'PLAN-URBANO',
          name: 'RutaPay Urbano Anual',
          annualPriceUsd: 29.00,
          durationDays: 365,
          active: true,
          discountPct: 10,
          includedStaysPerMonth: 0,
          includedHoursPerStay: 0,
          priorityBookingHours: 12,
          applicableAllyIds: ['ALLY-01', 'ALLY-02'],
          benefitSummary: '10% de descuento en todos los estacionamientos aliados operativos y acceso anticipado de 12h.',
          autoRenewDefault: false
        }
      ],
      subscriptions: [
        {
          id: 'SUB-301',
          userId: 'USR-CLIENT-01',
          planId: 'PLAN-URBANO',
          status: 'expired', // active | expired | cancelled
          startDate: toLocalDateInput(lastYear),
          endDate: toLocalDateInput(expiredDate),
          autoRenew: false,
          pricePaidUsd: 29.00,
          staysUsedThisMonth: 0,
          simulatedPaymentId: 'PAY-SUB-301',
          paymentStatus: 'approved',
          simulated: true
        }
      ],
      reservations: [
        {
          id: 'RES-8001',
          lotId: 'PK-001',
          spotId: 'PK-001-A01',
          spotCode: 'A-01',
          userId: 'USR-DEMO-OTHER',
          userName: 'Marco Delgado (Demo)',
          vehiclePlate: 'AF712KL',
          vehicleType: 'sedan',
          start: createRelativeIso(1, 9, 0),
          end: createRelativeIso(1, 13, 0),
          hours: 4,
          baseAmountUsd: 10.00,
          discountUsd: 0,
          includedBenefitUsd: 0,
          finalAmountUsd: 10.00,
          finalAmountBs: 524.00,
          appliedPlanId: null,
          appliedBenefitNote: '',
          status: 'confirmed', // pending | confirmed | cancelled | expired | completed
          paymentId: 'PAY-8001',
          paymentStatus: 'approved', // pending | approved | rejected | cancelled
          simulated: true,
          createdAt: `${todayStr}T08:15`
        },
        {
          id: 'RES-8002',
          lotId: 'PK-002',
          spotId: 'PK-002-C01',
          spotCode: 'C-01',
          userId: 'USR-CLIENT-01',
          userName: 'Sofía Herrera',
          vehiclePlate: 'AC308RT',
          vehicleType: 'sedan',
          start: createRelativeIso(2, 10, 0),
          end: createRelativeIso(2, 15, 0),
          hours: 5,
          baseAmountUsd: 15.00,
          discountUsd: 0,
          includedBenefitUsd: 0,
          finalAmountUsd: 15.00,
          finalAmountBs: 786.00,
          appliedPlanId: null,
          appliedBenefitNote: 'Tope tarifa diaria aplicada ($15.00 ref.)',
          status: 'confirmed',
          paymentId: 'PAY-8002',
          paymentStatus: 'approved',
          simulated: true,
          createdAt: `${todayStr}T09:20`
        }
      ],
      payments: [
        {
          id: 'PAY-SUB-301',
          kind: 'subscription',
          refId: 'SUB-301',
          userId: 'USR-CLIENT-01',
          amountUsd: 29.00,
          amountBs: 1519.60,
          status: 'approved',
          method: 'Simulador RutaPay',
          createdAt: toLocalDateInput(lastYear),
          simulated: true
        },
        {
          id: 'PAY-8001',
          kind: 'reservation',
          refId: 'RES-8001',
          userId: 'USR-DEMO-OTHER',
          amountUsd: 10.00,
          amountBs: 524.00,
          status: 'approved',
          method: 'Pago Móvil (Simulado)',
          createdAt: `${todayStr}T08:15`,
          simulated: true
        },
        {
          id: 'PAY-8002',
          kind: 'reservation',
          refId: 'RES-8002',
          userId: 'USR-CLIENT-01',
          amountUsd: 15.00,
          amountBs: 786.00,
          status: 'approved',
          method: 'Pago Móvil (Simulado)',
          createdAt: `${todayStr}T09:20`,
          simulated: true
        }
      ],
      incidents: [
        {
          id: 'INC-101',
          lotId: 'PK-001',
          spotId: 'PK-001-B03',
          severity: 'medium',
          status: 'open',
          message: 'Sensor de ocupación en puesto B-03 marcado fuera de servicio (demo).',
          createdAt: `${todayStr}T07:45`
        },
        {
          id: 'INC-102',
          lotId: 'PK-004',
          spotId: null,
          severity: 'low',
          status: 'open',
          message: 'Documentación de aliado CCCT Nivel C2 pendiente de aprobación admin.',
          createdAt: `${tomorrowStr}T00:00`
        }
      ]
    };
  }

  return {
    VEHICLE_TYPES,
    CANCELLATION_POLICY,
    toLocalDateInput,
    createRelativeIso,
    createInitialParkingState
  };
})();
