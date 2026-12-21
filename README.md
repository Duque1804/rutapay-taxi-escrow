# RutaPay · Taxis en Bs con Custodia Escrow en USDT

Prototipo interactivo **Mobile-First** preparado para ejecutarse en navegador y empaquetarse con **Capacitor** para **Android (.apk)** e **iOS (.ipa)**.

## Cómo generar el archivo `.apk` gratis en la nube (GitHub Actions)

No necesitas instalar Android Studio ni Node.js en tu computadora:

1. Crea un repositorio nuevo en tu cuenta de **GitHub** (público o privado).
2. Sube todo el contenido de esta carpeta (`taxi-escrow-usdt`) a la rama `main` (o `master`), asegurándote de incluir la carpeta `.github/workflows/android-apk.yml`.
3. En GitHub, entra a la pestaña **Actions** de tu repositorio.
4. Verás ejecutándose el flujo **Build Android APK (Capacitor)** (también puedes iniciarlo manualmente con el botón **Run workflow**).
5. Cuando termine (en ~2-3 minutos), entra en la ejecución completada y descarga el artefacto **`RutaPay-Android-Debug-APK`** (un `.zip` que contiene `app-debug.apk`).
6. Copia `app-debug.apk` a tu teléfono Android, ábrelo y acepta instalar desde orígenes desconocidos para probar la app nativa.

## Próximo paso: iOS (iPhone)

La configuración de `capacitor.config.json` (`com.rutapay.taxi.escrow`) ya es compatible con iOS. Cuando quieras generar la versión iOS, solo agregaremos `@capacitor/ios` y un job en `macos-latest` con Xcode.


## Actualización UX/UI: selector de servicios y estacionamientos de demostración

Esta versión agrega una pantalla principal para elegir entre **Taxi** y **Estacionamientos**, recuerda el último módulo abierto y permite volver al selector desde el módulo de taxi. El flujo de taxi y sus funciones originales se conservan en `app.js`; la selección de servicio se añade como capa de navegación.

El módulo de estacionamientos de demostración incluye búsqueda local, filtros, puestos individuales de prueba, reservas por fechas, validación de solapamientos dentro del almacenamiento local, cancelación, cálculo de tarifa diaria y activación de una suscripción anual ficticia. Los pagos siguen siendo simulados.

### Limitaciones importantes

- El repositorio original no contiene un sistema de autenticación real ni una validación de identidad; el selector de servicios no se presenta como autenticación. Antes de producción debe integrarse una autenticación adecuada.
- Los estacionamientos y sus ubicaciones son datos ficticios de demostración, no aliados confirmados. No hay mapa/cartografía conectada ni disponibilidad en tiempo real.
- Las reservas y suscripciones se guardan en `localStorage` en este prototipo. No se sincronizan entre dispositivos ni usuarios; la prevención de solapamientos solo funciona sobre los datos locales del navegador.
- La suscripción anual es una demostración de estado y vigencia; sus beneficios comerciales aún no están configurados y no se aplican descuentos.
- No se integraron pasarelas ni pagos reales.

### Verificación ejecutada

- `node --check app.js` — correcto.
- `node --check data.js` — correcto.
- `node --check scripts/prepare-www.js` — correcto.
- `npm run build` — correcto; se generó el paquete web en `www/`.

No se completó una prueba end-to-end en navegador ni una compilación APK en este entorno.

## Mapa de estacionamientos (demostración)

El módulo de estacionamientos usa Leaflet 1.9.4 desde CDN y teselas del servidor estándar de OpenStreetMap. Se requiere conexión a Internet para cargar la biblioteca y las teselas. La atribución de OpenStreetMap se muestra en el mapa.

Las coordenadas incluidas para Chacao, Altamira y Las Mercedes son aproximadas y solo ilustrativas; no representan estacionamientos aliados confirmados. Los marcadores muestran la disponibilidad derivada de las reservas locales de demostración. Esta información no está sincronizada entre dispositivos y no debe interpretarse como disponibilidad real.

El servidor público de teselas de OpenStreetMap tiene una política de uso y no ofrece una garantía de servicio. Si RutaPay escala a producción, evalúa un proveedor de teselas o una infraestructura adecuada y respeta sus condiciones de uso: https://operations.osmfoundation.org/policies/tiles/.
