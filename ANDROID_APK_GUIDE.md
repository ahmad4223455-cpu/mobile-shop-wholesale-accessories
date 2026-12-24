# Android APK, Printing & Storage Guide — SHAHZAD WEB DEVELOPER

## 1. Progressive Web App (PWA) Installation (Instant, No Build Needed)
This application already includes a complete Web App Manifest, Service Worker (via `vite-plugin-pwa`), icons (`192x192`, `512x512`, `maskable 512x512`, `apple-touch-icon 180x180`), and an in-app **Install App** button.

1. Open the published HTTPS URL in **Google Chrome on Android**.
2. Tap **Install App** inside the app (or tap Chrome menu `⋮` → **Add to Home screen / Install app**).
3. Launch from the home screen in standalone full-screen mode.

## 2. Build a Signed Android APK / AAB (Google Bubblewrap TWA)
After publishing your app to a custom HTTPS domain:

```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest https://YOUR-DOMAIN/manifest.webmanifest
bubblewrap build
```

This generates:
- `app-release-signed.apk` (install directly on Android phones)
- `app-release-bundle.aab` (upload to Google Play Console)

Ensure your `assetlinks.json` is hosted at `https://YOUR-DOMAIN/.well-known/assetlinks.json` so the Android status bar and address bar remain completely hidden.

## 3. Universal Printing Integration (Bluetooth, USB OTG & Wi-Fi)

### A. Browser / System Print (Laptop, Desktop, Android Mopria, AirPrint)
Works immediately with zero setup for **A4**, **80mm**, and **58mm** printers connected over Wi-Fi, USB, or Windows/Mac/Android print queues.

### B. Direct Web Bluetooth, WebUSB & Web Serial (Chrome/Edge)
- **Web Bluetooth**: Direct BLE 58mm/80mm ESC/POS thermal printing from Chrome/Edge.
- **WebUSB**: Direct USB thermal printing on laptops and Android USB OTG.
- **Web Serial**: USB-to-Serial / COM port thermal printers (9600–115200 baud).

### C. Wi-Fi / LAN Thermal Print Bridge (TCP Port 9100)
Browsers block raw TCP port `9100` sockets directly. To print directly to an ESC/POS network printer without the OS print dialog, run a small local HTTP bridge on the shop PC/Raspberry Pi exposing:
- `GET /health` → returns HTTP `200 OK` (verified before the app displays Connected)
- `POST /print` → accepts `{ dataBase64, paperSize, format: "escpos" }` and forwards decoded bytes to `<PRINTER_IP>:9100`

### D. Android APK Native Printing (Bluetooth SPP, USB OTG & Wi-Fi TCP:9100)
1. **Zero-code Android option (`RawBT`)**: Install **RawBT Print Service** from Google Play on the Android device. Select **Android APK / RawBT** inside **Printer Settings**. The app sends ESC/POS base64 bytes via the `rawbt:base64,...` intent directly to your paired Bluetooth SPP, USB OTG, or Wi-Fi printer.
2. **Custom Capacitor / Android WebView Bridge**: Register a native `@JavascriptInterface` named `AndroidPrinter` exposing:
   ```kotlin
   class AndroidPrinterBridge(private val context: Context) {
     @JavascriptInterface fun isConnected(): Boolean = /* check BT/USB/TCP socket */
     @JavascriptInterface fun getPrinterName(): String = /* active device name */
     @JavascriptInterface fun printEscPos(base64Data: String, printerType: String): Boolean {
       val bytes = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT)
       // Route to BluetoothSocket (SPP UUID 00001101-0000-1000-8000-00805F9B34FB),
       // Android UsbManager (USB OTG bulk-OUT endpoint), or Socket(ip, 9100)
       return true
     }
     @JavascriptInterface fun disconnect() { /* close socket */ }
   }
   webView.addJavascriptInterface(AndroidPrinterBridge(this), "AndroidPrinter")
   ```
   The web app automatically detects `window.AndroidPrinter` when running inside the native APK and verifies `isConnected()` before reporting connected status.

## 4. Firebase Storage Security Rules (`storage.rules`)
Tenant-scoped invoice archive uploads write to:
`shops/{shopId}/invoices/{invoiceId}/{filename}` with custom metadata `{ tenantId, shopId, invoiceId }`.

To enable cloud PNG/PDF archiving:
1. Open **Firebase Console** → Project `gen-lang-client-0815630712` → **Storage** and click **Get Started**.
2. Deploy `/storage.rules` via Firebase Console (**Storage → Rules**) or `firebase deploy --only storage`.
3. Note: If your Firestore database uses a named database ID (`ai-studio-0cc98ca6-dc78-4bb7-a2c4-4087db549b21`) rather than `(default)`, update the `firestore.get(...)` database path inside `storage.rules` (or mirror `shopId` via Firebase Auth custom claims) so Storage rules match your exact Firestore database.

## 5. Enabling Optional Email/Password Auth in Firebase Console
Google Sign-In works out of the box. To also allow Email & Password sign-in:
1. Open **Firebase Console** → Project `gen-lang-client-0815630712`.
2. Go to **Authentication** → **Sign-in method**.
3. Enable **Email/Password**.
4. Create shop owner email/password accounts matching each shop's registered `loginEmail`.
5. Note: Security rules enforce `email_verified == true`. Users signing in with email/password receive a one-click **Resend Verification Email** button inside the app.

## 6. Backup & Security Review
- All shop data is stored in **Cloud Firestore** with automatic tenant isolation (`tenantId`).
- Shop owners can export CSV backups from **Reports** and invoice PNG/JPG/PDF copies from **Invoices**.
- Always review and test `firestore.rules` and `storage.rules` before broad production deployments.

Developer Support: **SHAHZAD WEB DEVELOPER** — `03170670155`
