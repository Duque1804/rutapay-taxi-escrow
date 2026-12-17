window.RUTAPAY_DATA = (function () {
  const ZONES = [
    { id: 'altamira', name: 'Plaza Altamira', area: 'Chacao', x: 220, y: 46 },
    { id: 'palos_grandes', name: 'Los Palos Grandes', area: 'Chacao', x: 255, y: 38 },
    { id: 'las_mercedes', name: 'Las Mercedes (Tolón)', area: 'Baruta', x: 235, y: 88 },
    { id: 'ccct', name: 'CCCT · Chuao', area: 'Chacao', x: 205, y: 74 },
    { id: 'sabana_grande', name: 'Sabana Grande', area: 'Libertador', x: 155, y: 58 },
    { id: 'plaza_venezuela', name: 'Plaza Venezuela', area: 'Libertador', x: 138, y: 64 },
    { id: 'la_castellana', name: 'La Castellana', area: 'Chacao', x: 206, y: 34 },
    { id: 'el_hatillo', name: 'Pueblo de El Hatillo', area: 'El Hatillo', x: 295, y: 108 },
    { id: 'el_paraiso', name: 'El Paraíso · Multiplaza', area: 'Libertador', x: 96, y: 78 },
    { id: 'maiquetia', name: 'Aeropuerto Maiquetía', area: 'La Guaira', x: 42, y: 22 }
  ];

  const TIERS = {
    standard: {
      id: 'standard',
      name: 'Urbano',
      desc: 'Sedán con A/C',
      baseUsdt: 2.2,
      perKmUsdt: 0.58
    },
    comfort: {
      id: 'comfort',
      name: 'Confort',
      desc: 'SUV / Ejecutivo',
      baseUsdt: 3.4,
      perKmUsdt: 0.78
    }
  };

  const PLATFORM_ACCOUNTS = {
    pago_movil: {
      label: 'Pago Móvil',
      bank: 'Banesco (0134)',
      rif: 'J-50482910-4',
      phone: '0414-8824910'
    },
    transferencia: {
      label: 'Transferencia Bancaria',
      bank: 'Banco Mercantil (0105)',
      rif: 'J-50482910-4',
      account: '0105-0082-11-1084920312'
    }
  };

  const BANKS = [
    'Banesco',
    'Banco de Venezuela',
    'Banco Mercantil',
    'BBVA Provincial',
    'Bancamiga',
    'BNC'
  ];

  function createInitialState() {
    return {
      activeRole: 'client',
      subtabs: {
        client: 'quote',
        driver: 'board',
        admin: 'overview'
      },
      adminFilter: 'all',
      exchangeRateBs: 52.40,
      commissionPct: 12,
      autoReleaseOnComplete: true,
      quoteDraft: {
        originId: 'altamira',
        destinationId: 'las_mercedes',
        tierId: 'standard',
        paymentMethod: 'pago_movil',
        senderBank: 'Banesco',
        reference: ''
      },
      activeClientRideId: null,
      driver: {
        id: 'DRV-108',
        name: 'Carlos Mendoza',
        vehicle: 'Toyota Corolla Gris 2021',
        plate: 'AB492CD',
        rating: 4.94,
        walletAddress: 'T9xKm4vP2nR7wQ1zB8qLp',
        network: 'TRC-20',
        isOnline: true,
        walletBalanceUsdt: 24.64
      },
      rides: [
        {
          id: 'VJ-2041',
          escrowId: 'ESC-9041',
          clientName: 'Andrea Rojas',
          originId: 'la_castellana',
          originName: 'La Castellana',
          destinationId: 'el_hatillo',
          destinationName: 'Pueblo de El Hatillo',
          distanceKm: 13.8,
          durationMin: 26,
          tierId: 'comfort',
          amountBs: 742.51,
          amountUsdt: 14.17,
          commissionPct: 12,
          commissionUsdt: 1.70,
          driverNetUsdt: 12.47,
          paymentMethod: 'Pago Móvil',
          paymentBank: 'Mercantil',
          paymentRef: 'PM-884129',
          rideStatus: 'searching',       // searching | assigned | in_progress | completed | cancel_requested | cancelled
          escrowStatus: 'locked',        // locked | released | refunded
          driverId: null,
          driverName: null,
          createdAt: 'Hoy · 10:42 AM',
          refundPolicyNote: ''
        },
        {
          id: 'VJ-2042',
          escrowId: 'ESC-9042',
          clientName: 'Luis Fernando Gil',
          originId: 'sabana_grande',
          originName: 'Sabana Grande',
          destinationId: 'ccct',
          destinationName: 'CCCT · Chuao',
          distanceKm: 6.4,
          durationMin: 15,
          tierId: 'standard',
          amountBs: 309.68,
          amountUsdt: 5.91,
          commissionPct: 12,
          commissionUsdt: 0.71,
          driverNetUsdt: 5.20,
          paymentMethod: 'Transferencia',
          paymentBank: 'Banesco',
          paymentRef: 'TR-401928',
          rideStatus: 'searching',
          escrowStatus: 'locked',
          driverId: null,
          driverName: null,
          createdAt: 'Hoy · 10:47 AM',
          refundPolicyNote: ''
        },
        {
          id: 'VJ-2039',
          escrowId: 'ESC-9039',
          clientName: 'María Gabriela Peña',
          originId: 'palos_grandes',
          originName: 'Los Palos Grandes',
          destinationId: 'maiquetia',
          destinationName: 'Aeropuerto Maiquetía',
          distanceKm: 28.5,
          durationMin: 44,
          tierId: 'comfort',
          amountBs: 1343.01,
          amountUsdt: 25.63,
          commissionPct: 12,
          commissionUsdt: 3.08,
          driverNetUsdt: 22.55,
          paymentMethod: 'Pago Móvil',
          paymentBank: 'Bancamiga',
          paymentRef: 'PM-771204',
          rideStatus: 'completed',
          escrowStatus: 'locked', // Listo para prueba manual en Motor de Liberación del Admin
          driverId: 'DRV-108',
          driverName: 'Carlos Mendoza',
          createdAt: 'Hoy · 09:35 AM',
          refundPolicyNote: ''
        },
        {
          id: 'VJ-2038',
          escrowId: 'ESC-9038',
          clientName: 'José Gregorio Silva',
          originId: 'el_paraiso',
          originName: 'El Paraíso · Multiplaza',
          destinationId: 'altamira',
          destinationName: 'Plaza Altamira',
          distanceKm: 11.2,
          durationMin: 22,
          tierId: 'standard',
          amountBs: 455.88,
          amountUsdt: 8.70,
          commissionPct: 12,
          commissionUsdt: 1.04,
          driverNetUsdt: 7.66,
          paymentMethod: 'Pago Móvil',
          paymentBank: 'Venezuela',
          paymentRef: 'PM-669012',
          rideStatus: 'cancel_requested',
          escrowStatus: 'locked', // Listo para prueba en Motor de Reembolso del Admin
          driverId: 'DRV-108',
          driverName: 'Carlos Mendoza',
          createdAt: 'Hoy · 09:10 AM',
          refundPolicyNote: 'Pasajero canceló antes de abordar'
        },
        {
          id: 'VJ-2035',
          escrowId: 'ESC-9035',
          clientName: 'Valeria Duque',
          originId: 'altamira',
          originName: 'Plaza Altamira',
          destinationId: 'maiquetia',
          destinationName: 'Aeropuerto Maiquetía',
          distanceKm: 26.8,
          durationMin: 40,
          tierId: 'standard',
          amountBs: 929.58,
          amountUsdt: 17.74,
          commissionPct: 12,
          commissionUsdt: 2.13,
          driverNetUsdt: 15.61,
          paymentMethod: 'Pago Móvil',
          paymentBank: 'Banesco',
          paymentRef: 'PM-552180',
          rideStatus: 'completed',
          escrowStatus: 'released',
          driverId: 'DRV-108',
          driverName: 'Carlos Mendoza',
          createdAt: 'Ayer · 06:18 PM',
          refundPolicyNote: ''
        },
        {
          id: 'VJ-2034',
          escrowId: 'ESC-9034',
          clientName: 'Diego Zambrano',
          originId: 'plaza_venezuela',
          originName: 'Plaza Venezuela',
          destinationId: 'las_mercedes',
          destinationName: 'Las Mercedes (Tolón)',
          distanceKm: 10.6,
          durationMin: 20,
          tierId: 'comfort',
          amountBs: 537.10,
          amountUsdt: 10.25,
          commissionPct: 12,
          commissionUsdt: 1.23,
          driverNetUsdt: 9.03,
          paymentMethod: 'Transferencia',
          paymentBank: 'Provincial',
          paymentRef: 'TR-550912',
          rideStatus: 'completed',
          escrowStatus: 'released',
          driverId: 'DRV-108',
          driverName: 'Carlos Mendoza',
          createdAt: 'Ayer · 03:40 PM',
          refundPolicyNote: ''
        },
        {
          id: 'VJ-2033',
          escrowId: 'ESC-9033',
          clientName: 'Camila Torres',
          originId: 'ccct',
          originName: 'CCCT · Chuao',
          destinationId: 'el_paraiso',
          destinationName: 'El Paraíso · Multiplaza',
          distanceKm: 12.1,
          durationMin: 24,
          tierId: 'standard',
          amountBs: 483.13,
          amountUsdt: 9.22,
          commissionPct: 12,
          commissionUsdt: 1.11,
          driverNetUsdt: 8.11,
          paymentMethod: 'Pago Móvil',
          paymentBank: 'Mercantil',
          paymentRef: 'PM-441008',
          rideStatus: 'cancelled',
          escrowStatus: 'refunded',
          driverId: null,
          driverName: null,
          createdAt: 'Ayer · 01:12 PM',
          refundPolicyNote: 'Reembolso 100% en Bs (483.13 Bs) antes de asignación'
        }
      ]
    };
  }

  return {
    ZONES,
    TIERS,
    PLATFORM_ACCOUNTS,
    BANKS,
    createInitialState
  };
})();
