# RutaPay · Taxi Escrow y Estacionamientos Aliados

Prototipo interactivo **Mobile-First** preparado para ejecutarse en navegador y empaquetarse con **Capacitor 6** para **Android (.apk)** e **iOS (.ipa)**.

> **Importante:** Todos los pagos, sesiones, suscripciones y datos de estacionamientos son **locales y simulados** (sin backend ni transacciones reales).

## Qué incluye esta versión

- **Acceso y validación local (`auth.js`):** pantalla de validación de sesión, inicio de sesión, registro, manejo de sesión vencida y preferencia de último servicio aislada por usuario.
- **Selector de servicios (`shell.js`):** dos tarjetas claras (**TAXI** y **ESTACIONAMIENTOS**), acceso rápido al último servicio utilizado, perfil, ayuda y cierre de sesión.
- **Servicio Taxi preservado (`data.js`, `app.js`):** conserva cotización en Bs/USDT, custodia escrow simulada, tablero del conductor, billetera USDT y panel admin de comisiones/liberación/reembolso.
- **Estacionamientos Aliados (`parking-data.js`, `parking.js`):** catálogo con búsqueda y filtros, vista esquemática de referencia, puestos individuales con disponibilidad por intervalos horarios, prevención de reservas solapadas en lógica de datos, tarifas diarias, suscripciones anuales configurables, pagos simulados, panel del aliado y panel admin.

## Cuentas de prueba (clave: `demo123`)

| Rol | Correo | Acceso |
| --- | --- | --- |
| Cliente | `cliente@rutapay.demo` | Taxi Cliente + Estacionamientos |
| Conductor | `conductor@rutapay.demo` | Taxi Conductor + Estacionamientos |
| Aliado | `aliado@rutapay.demo` | Gestión de estacionamientos `ALLY-01` |
| Admin | `admin@rutapay.demo` | Acceso total multi-rol (Taxi + Aliados + Admin) |

## Pruebas y compilación web local

```bash
npm run build
node tests/verify-core.js
```

`npm run build` ejecuta `scripts/prepare-www.js` y copia `index.html`, `styles.css`, `data.js`, `auth.js`, `app.js`, `parking-data.js`, `parking.js` y `shell.js` dentro de `www/`.

## Cómo generar el `.apk` gratis en GitHub Actions

1. Sube todos los archivos de esta carpeta a tu repositorio en GitHub (rama `main` o `master`), asegurándote de incluir `.github/workflows/android-apk.yml`.
2. En GitHub, abre la pestaña **Actions**.
3. Ejecuta o espera a que finalice **Build Android APK (Capacitor)** (también puedes lanzarlo manualmente con **Run workflow**).
4. Descarga el artefacto **`RutaPay-Android-Debug-APK`**, descomprímelo e instala `app-debug.apk` en tu Android.
