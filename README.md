<p align="center"><img src="docs/logo.svg" width="96" alt="Logo: casa con un signo de pesos"></p>

# HouseFinanceAdmin

Finanzas de tarjetas de crédito para **dos personas** (MXN): qué se gastó, en qué tarjeta, cuándo es el
corte y cuánto hay que pagar. App Android + dashboard web + backend en Supabase.

**Web en producción:** https://house-finance-admin.vercel.app (Vercel, se redespliega con cada push a `main`).

**Descargar la app (Android):** https://house-finance-admin.vercel.app/descargar

> Las capturas usan **datos de demostración inventados**, no cuentas reales.

## Capturas

### App Android (tres temas: Aurora, Claro y Minimal; el de las capturas es Aurora)

| Resumen | Gastos | Tarjetas | Cuenta y alertas |
|---|---|---|---|
| <img src="docs/screenshots/app-resumen.png" width="220"> | <img src="docs/screenshots/app-gastos.png" width="220"> | <img src="docs/screenshots/app-tarjetas.png" width="220"> | <img src="docs/screenshots/app-cuenta.png" width="220"> |

| Acciones rápidas (+) | Dividir cobro | Préstamos | Amigos |
|---|---|---|---|
| <img src="docs/screenshots/app-arco.png" width="220"> | <img src="docs/screenshots/app-dividir.png" width="220"> | <img src="docs/screenshots/app-prestamos.png" width="220"> | <img src="docs/screenshots/app-amigos.png" width="220"> |

| Compras a meses | Tema Claro |
|---|---|
| <img src="docs/screenshots/app-meses.png" width="220"> | <img src="docs/screenshots/app-resumen-claro.png" width="220"> |

### Dashboard web

![Resumen en modo claro](docs/screenshots/web-resumen-claro.png)

| Modo oscuro | Tarjetas |
|---|---|
| <img src="docs/screenshots/web-resumen-oscuro.png" width="420"> | <img src="docs/screenshots/web-tarjetas.png" width="420"> |

![Gastos](docs/screenshots/web-gastos.png)

| Nuevo gasto | Detalle de tarjeta | A meses |
|---|---|---|
| <img src="docs/screenshots/web-nuevo-gasto.png" width="280"> | <img src="docs/screenshots/web-detalle-tarjeta.png" width="280"> | <img src="docs/screenshots/web-meses.png" width="280"> |

## Qué hace

- **Cuentas de pareja** con código de invitación. Cada quien edita solo lo suyo; la vista "Ambos" es de lectura.
- **Tarjetas** con ciclo de corte/pago, límite, % de uso, color por banco y etiqueta "Banco ••1234".
  Se editan desde la app (nombre, banco, corte, pago, límite, **presupuesto mensual** y **color**).
- **Presupuesto mensual por tarjeta**: avisa a los dos cuando el gasto del mes lo supera.
- **Gastos** de contado o a meses (MSI) con la mensualidad en la que van, notas y categoría.
- **Categorías automáticas**: aprende de tu historial y, si no, usa palabras clave (Telcel → servicios,
  Caffenio → cafeterías, una taquería → comida…). 16 categorías por defecto.
- **Captura automática**: lee notificaciones de Billetera de Google y de apps de bancos; los cobros llegan a
  una bandeja para revisar. El mismo cobro por dos fuentes se deduplica en el servidor.
- **Estados de cuenta en PDF**: lectura en el teléfono y conciliación contra lo registrado. Los PDFs
  **escaneados** se leen con OCR local (ML Kit). Probado con Plata, Rappi, BBVA, Nu y Santander.
- **Pagos en efectivo o transferencia** con evidencia (foto/PDF) en un bucket privado.
- **Alertas de corte y pago**: avisos 3 días antes, 1 día antes y el mismo día (WorkManager). Tampoco
  avisan de lo que ya se pagó. Aparte: aviso al acercarse o pasarse del presupuesto, un aviso por cada cobro
  detectado ("Gastaste $X en Y", con su propio canal y interruptor) y recordatorio cada 15 días de un préstamo abierto.
- **Pagos a tarjeta**: cada corte cerrado queda `pagado`, `solo mínimo`, `parcial`, `pendiente` o `vencido`
  (o "sin registro" si la tarjeta nunca ha registrado un pago). Los pagos del estado de cuenta se detectan solos.
- **Resumen por quincena**: dos bloques con lo que se paga del 1 al 15 y del 16 a fin de mes. Pasado el 15, el
  primero pasa a "Próximo mes a pagar 1ª quincena". Cada tarjeta muestra lo que toca pagar, su fecha ("vence
  en 9 días") y "Debes en total"; se ordenan por vencimiento.
- **Calendario de compras a meses**: desde el Resumen ves, mes por mes, cuánto pagarás de mensualidades, de
  qué compra es cada una ("6 de 9"), cuáles terminan y cuánto te falta en total. Sale de todas las compras a
  meses, vengan de un estado de cuenta o de captura manual (también las de tarjetas archivadas), con las mismas
  reglas que el ciclo de cada tarjeta.
- **Conciliar con el banco**: capturas el "saldo utilizado" que muestra tu banco y la app te dice si cuadra o
  cuánto falta. Los estados de cuenta también cancelan una compra con su devolución y reconstruyen las compras
  a meses de bancos que solo listan cada mensualidad (Banamex).
- **Préstamos entre personas**, aparte de los gastos: abonos, saldo por persona y perdón de la deuda. El
  Resumen muestra "Por cobrar" (lo que te deben y lo que debes).
- **Amigos**: lista de personas con su saldo, búsqueda y filtros (te deben / debes / saldados), con el detalle
  de cada préstamo y un atajo para prestar a esa persona.
- **Dividir cobro**: reparte un gasto entre varias personas y crea los préstamos de cada parte de una vez.
- **Congelar tarjeta**: marca una tarjeta como congelada; no aparece al capturar gastos nuevos.
- **Primer uso guiado**: bienvenida, creación o unión al hogar con código y tutoriales dentro de la app.
- **Quincena actual**: la quincena en curso se marca en amarillo en el Resumen (app y web).
- **Presupuestos por categoría** individuales (cada quien el suyo; el gasto del hogar es visible para los dos),
  **gastos recurrentes** detectados y **reportes** de mes contra mes por categoría y por tarjeta.
- **Bloqueo con huella o PIN** del teléfono (opcional).
- **Metas de ahorro** (app y web): nombre, monto y fecha; te dice cuánto apartar por quincena y permite abonar.
  En la web, lo apartado se descuenta de "Puedes gastar hoy".
- **Búsqueda global** (app y web): por comercio, nota o monto exacto, en todos los meses.
- **Dashboard web / PWA** con las mismas pantallas que la app (Resumen, Tarjetas, Gastos con Movimientos /
  Efectivo / A meses, Préstamos y Amigos, Dividir, Importar estado de cuenta, Cuenta, tutoriales de primer
  uso) y el mismo login (correo o Google). Se instala en iPhone y Android, es responsivo y distingue si se abre
  en el navegador o ya instalada: el bloqueo con huella/Face ID solo se ofrece en la PWA instalada.
- **"Puedes gastar hoy"** (app y web): tu ingreso mensual (opcional, solo lo ves tú) menos lo gastado, los
  cargos fijos y lo que apartas para tus metas, entre los días que faltan del mes.
- **Exportar a CSV** (app y web): los gastos del mes tal como los ves (filtros incluidos), listos para Excel.
- **Resumen del mes como imagen, foto del ticket y gastos sin conexión** (web y Android, en el código de la
  próxima versión de la app): el resumen se comparte desde Movimientos; al escanear un ticket la foto queda
  adjunta al gasto; un gasto creado sin red se guarda en el teléfono (con su id, así que nunca se duplica) y se
  envía al abrir la app con conexión. En la web además ves lo último que cargó.
- **Login con límite de intentos** (web y Android): ver "Seguridad" más abajo.
- **Actualizaciones dentro de la app**: al abrirla avisa si hay versión nueva (`latest.json` en el bucket
  público), la descarga, verifica su SHA-256 y abre el instalador de Android. También en Cuenta →
  "Buscar actualizaciones".

## Arquitectura

```
android/   Kotlin + Jetpack Compose + supabase-kt (3 temas, fuente Plus Jakarta Sans)
web/       Next.js (App Router) + Tailwind v4 + supabase-js
supabase/  Postgres + RLS + funciones SQL + Edge Function `login` + pruebas pgTAP (migraciones versionadas)
scripts/   publish-android.ps1 (sube el APK y latest.json al bucket `releases`)
docs/      Capturas del README
```

### Web / PWA (`web/src`)

- `app/` una carpeta por pantalla (`/`, `/gastos`, `/efectivo`, `/meses`, `/tarjetas`, `/prestamos`, `/metas`,
  `/buscar`, `/cuenta`...). `components/` (Dock, Shell, WalletStack, AlertsCard, InstallCard...) y `lib/`
  (lógica pura con pruebas: ciclos, alertas, metas, resumen, cola sin conexión, bloqueo).
- `public/sw.js`: service worker (solo en producción) que guarda la última versión de las pantallas
  principales; `lib/offline.ts` guarda una copia de tus datos y la cola de gastos pendientes en el
  navegador (localStorage, sin cifrar; se borra al cerrar sesión).
- Despliegue: cada push a `main` publica la web en Vercel. Subir código de Android a `main` NO publica el APK.

- **Seguridad**: RLS por hogar en todas las tablas; el bucket de evidencias es privado.
- **Límite de intentos de login** con *token bucket* (cubeta de fichas que se rellena de forma continua, no
  en ventanas): **12 intentos por usuario por minuto** (1 ficha cada 5 s) y **30 por IP cada 20 s**
  (1.5 fichas/s). Al vaciarse no esperas a que acabe el minuto: las fichas regresan una a una. El estado vive
  en Postgres (`rate_limit_buckets`, función `take_token`, solo `service_role`) y la Edge Function
  `supabase/functions/login` es la única puerta de entrada de la web y de Android. Si el límite no se puede
  consultar, rechaza (falla cerrado). Responde 429 con `Retry-After`.
  *Límite conocido*: quien llame directo a `/auth/v1/token` de Supabase se salta esta función; conviene
  activar además las protecciones de Auth del panel de Supabase (CAPTCHA y límites propios).
- **Evidencias**: el bucket privado `evidence` guarda comprobantes de pagos y fotos de tickets, siempre bajo
  `<hogar>/<usuario>/`; la base rechaza rutas de otro dueño (`tx_evidence_prefix`, 10 MB máximo por archivo).
- **Privacidad**: los PDFs se leen y se reconocen **en el dispositivo**; solo se sube el archivo como
  evidencia si confirmas la importación. Las notificaciones no reconocidas se guardan solo en el teléfono.
- **Lógica en el servidor** (una sola fuente de verdad para app y web): ciclos de tarjeta, deduplicación de
  capturas, importación idempotente de estados de cuenta y sugerencia de categoría.

## Reglas de negocio

- El día de corte pertenece al ciclo que cierra; lo del día siguiente entra al corte siguiente.
- MSI: se registra el número de mensualidades y **en cuál va**; cada ciclo posterior carga una mensualidad.
- % de uso = (total del ciclo + saldo MSI pendiente) / límite de crédito.
- "Debes en total" = corte anterior sin pagar + total del ciclo + mensualidades que faltan. El saldo MSI incluye
  las compras con mensualidad 0 (la primera cae en el corte siguiente).
- El banco manda: importar un estado de cuenta ajusta corte, pago y límite de la tarjeta. La **fecha límite de
  pago** sale del estado de cuenta; si el ciclo aún no tiene estado, se copia el desfase en meses del último
  (hay bancos que cobran el mes siguiente al corte).
- Un estado de cuenta ya viene neto de los pagos hechos antes de su corte: por eso no se arrastra el sobrante
  del ciclo anterior cuando el monto sale de un estado importado.
- Un gasto a meses se cuenta por su mensualidad en el ciclo, no por su monto total. Los préstamos entre
  personas van aparte y no afectan los reportes de gasto.

## Desarrollo local

Requisitos: Docker Desktop, Node 20+, JDK 17, Android SDK 34.

```bash
# Backend local
npx supabase start
npx supabase test db supabase/tests/database/08_default_categories.test.sql   # pgTAP

# Web
cd web && cp .env.example .env.local   # URL y llave publishable de `npx supabase status`
npm install && npm run dev

# Android: crear android/local.properties (no versionado)
#   sdk.dir=...
#   supabase.url=http://127.0.0.1:54321    # con teléfono por USB: adb reverse tcp:54321 tcp:54321
#   supabase.key=<publishable key>
cd android && ./gradlew testDebugUnitTest installDebug
```

Una copia de demostración (otro paquete, no toca tu sesión):
`./gradlew assembleDebug -Pdemo -Psupabase.url=... -Psupabase.key=...`

### Publicar una versión nueva de la app

```bash
cd android && ./gradlew assembleRelease     # sube versionCode/versionName en app/build.gradle.kts antes
cd .. && ./scripts/publish-android.ps1 -Notes "Qué cambió"
```

El script sube el APK firmado y `latest.json` al bucket `releases`, verifica el hash descargado y la
página `/descargar` toma la versión sola. La llave de firma NO está en el repo (`android/keystore.properties`).

### Producción en Supabase Cloud

```bash
npx supabase login            # en una terminal real (abre el navegador)
npx supabase link --project-ref <ref>
npx supabase db push          # aplica las migraciones
npx supabase functions deploy login --no-verify-jwt   # el login con límite de intentos
```

La función `login` debe estar desplegada **antes** de publicar clientes que la usan. Para probarla en local:
`npx supabase functions serve login --no-verify-jwt`.

Apunta la app y la web a la URL del proyecto y su llave **publishable**. Desactiva "Confirm email" en
Authentication si no quieres confirmar correos.

## Pruebas

- **Android**: más de 440 pruebas unitarias (parsers de cobros y estados, OCR, alertas, ciclos, conciliación,
  quincenas, préstamos, amigos, dividir cobro, respuestas del login, reportes).
- **Web**: `cd web && npm run typecheck && npm test && npm run build` (72 pruebas: ciclos, quincenas, login,
  alertas, metas, resumen, cola sin conexión, instalación, menú del +, calendario, íconos de categoría).
- **Base de datos**: pgTAP por archivo en `supabase/tests/database/` (incluye el rate limit del login:
  12 intentos pasan, el 13 se rechaza, recarga parcial y claves por IP independientes).
  Los archivos usan correos de prueba fijos: si tu base local ya tiene ese usuario, corre uno por uno.

## Estado

Publicado: app Android 1.25.0 (con Gastos de encabezado que se esconde al hacer scroll, buscador con recientes e ideas y acciones junto al título; desde la 1.24.0 trae foto del ticket, resumen compartible y gastos sin conexión; desde la 1.23.0 trae "Puedes gastar hoy" y CSV; desde la 1.22.0 incluye metas de ahorro, búsqueda global y el aviso que sugiere abonar un
préstamo cuando recibes una transferencia de quien te debe; los patrones de esa detección son genéricos y
faltan notificaciones reales de bancos para afinarlos) y la web/PWA con las funciones de arriba.

La web ya trae el rediseño de Nuevo gasto, selector de fecha, tarjeta
visual, Detalle con pestañas, Editar tarjeta y gráfica de A meses.

Pendiente:
- Mostrar en la app Android cuántos gastos esperan red.
- Capturas de la app Android con datos de demostración (hace falta un proyecto de Supabase de demostración).
- Modos de cuenta Familia / Solo / Solo y amigos: ver [docs/modos-de-cuenta.md](docs/modos-de-cuenta.md).
- Probar la PWA en un iPhone real (instalación, Face ID, compartir) y después añadir notificaciones Web Push.
- Respaldos automáticos de la base (pausado).
- Las pruebas pgTAP de metas y de `evidence_path` no existen todavía; las migraciones ya están en producción.
