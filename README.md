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
