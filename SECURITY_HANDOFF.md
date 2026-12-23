# Handoff de seguridad: autenticación y protección de datos

## Punto de continuación

- Repositorio: `Dvargas2332/Appointments-Melon`
- Rama de trabajo: `security/auth-hardening`
- Rama base: `main`
- `main` verificada en: `837dbd11ba0ccc42d4484bdbbc86899477a39507`
- Último commit de código antes de este documento: `d5afc9ff9a7c4d3f3cb42eeaa23135e740ee7a8f`
- El commit que incorpora este documento es el punto de entrega para el segundo grupo.

No se modificó `main`, no se creó un pull request, no se fusionó ninguna rama y no se desplegó en producción.

## Estado real de la entrega

Los cuatro bloques tienen cambios de código implementados y revisados estáticamente mediante GitHub. Esto **no equivale a una validación dinámica aprobada**.

El entorno local de ejecución dejó de responder, incluso para comandos elementales. Por ese motivo no fue posible ejecutar npm, TypeScript, Jest, ESLint, Prisma, Docker, Expo ni las pruebas de humo. Tampoco se pudo crear un workflow de GitHub Actions porque el token disponible respondió 403 para esa operación.

No se afirma que la rama compile, que las pruebas pasen ni que Expo Go haya quedado levantado.

## 1. OAuth, sesiones y tokens

Cambios principales:

- La identidad OAuth se deriva de tokens validados del proveedor; no se confía en correo, nombre o identidad enviados libremente por el cliente.
- Se validan issuer, audience, firma/JWKS y correo verificado según el proveedor.
- El flujo móvil utiliza PKCE y el canje sensible se realiza en el servidor.
- El consentimiento se exige al registrar cuentas y también a cuentas OAuth nuevas o sin consentimiento vigente.
- Access token y refresh token están separados. El access token tiene una duración predeterminada de 15 minutos y el refresh token, de 30 días.
- Cada refresh token incorpora un nonce aleatorio y en PostgreSQL solo se conserva su hash SHA-256.
- La rotación es atómica mediante una actualización condicionada al hash anterior.
- La reutilización de un refresh token provoca revocación global mediante `tokenVersion`.
- Cada access token autenticado comprueba que la sesión y su versión sigan vigentes.
- El logout revoca la sesión individual.
- Un cambio sensible de correo o contraseña revoca las demás sesiones.
- El script de humo incluye casos de rotación, reutilización, revocación y logout, pero todavía no se ha ejecutado.

Archivos principales: `services/api/src/services/auth.service.ts`, `services/api/src/modules/auth.controller.ts`, `apps/app/src/context/AuthContext.tsx`, `apps/app/src/api/client.ts`, `apps/app/src/screens/LoginScreen.tsx` y `services/api/scripts/smoke-local.js`.

## 2. Credenciales locales y ciclo de vida de la cuenta

Cambios principales:

- Los tokens persistentes se guardan con `expo-secure-store`; AsyncStorage queda reservado para datos locales que no equivalen a credenciales.
- Las claves de actividades, notificaciones y calendario se separan por usuario.
- Se eliminan claves legacy de tokens y datos globales.
- La persistencia de sesión es fail-safe: un error de escritura elimina los tokens parcialmente guardados.
- Si falla la hidratación del usuario después del login, se limpia el estado local y se conserva el error de autenticación original.
- El logout intenta la revocación remota incluso si falla la limpieza local; el cierre local también funciona sin conexión.
- Cambiar realmente el correo o la contraseña exige la contraseña actual. Cambiar solo el correo ya no exige una contraseña nueva.
- La eliminación de cuenta borra sesiones, notificaciones, actividades y citas relacionadas. Para negocios se aplica la cascada correspondiente sobre negocio, servicios y horarios.
- Los motivos de baja quedan anonimizados: no conservan `userId` ni correo.
- La migración `20261122010000_anonymize_deletion_feedback` anonimiza registros existentes y permite correo nulo.
- Se retiraron operaciones sensibles duplicadas del servicio de reservas y el monolito legacy quedó sustituido por un stub inerte. El entry point activo es `apps/app/index.js` → `apps/app/src/AppRoot.tsx`.

Archivos principales: `apps/app/src/context/AuthContext.tsx`, `apps/app/src/screens/AccountScreen.tsx`, `services/api/src/services/account-security.service.ts`, `services/api/src/services/booking.service.ts`, `apps/app/App.tsx` y la migración indicada.

## 3. Abuso, permisos, consentimiento y privacidad

Cambios principales:

- Hay rate limiting en memoria por IP y categoría de ruta, con configuración de proxy explícita mediante `TRUST_PROXY_HOPS`.
- Los DTO usan Zod estricto, límites de longitud y límites de cuerpo JSON/URL-encoded.
- Los logos se restringen a HTTPS o data URI PNG/JPEG/WebP, con data URI de hasta 250 000 caracteres y un máximo estimado de 180 000 bytes base64.
- La app valida el logo antes de seleccionarlo o guardarlo con el mismo criterio del API.
- Registro, perfil y negocio tienen límites de entrada alineados con el backend.
- El calendario solo administra eventos creados por Melon; no importa una agenda personal completa.
- La agenda del cliente no llama a `getEventsAsync` y protege la carga asíncrona de actividades contra actualizaciones posteriores al desmontaje.
- Los permisos Android son explícitos y los permisos innecesarios están bloqueados.
- Existe retención automática para citas, notificaciones, motivos de baja y sesiones.
- El seed y las cuentas de humo usan únicamente identidades demo y consentimiento explícito.

Archivos principales: `services/api/src/main.ts`, `services/api/src/modules/users.controller.ts`, `services/api/src/modules/business.controller.ts`, `apps/app/app.json`, `apps/app/src/screens/ClientAgendaScreen.tsx`, `apps/app/src/screens/business/BusinessProfileSheet.tsx` y `apps/app/src/screens/RegisterSheet.tsx`.

## 4. Dependencias, límites y operación segura

Cambios principales:

- `expo-secure-store` está declarado como `~15.0.8` y registrado como plugin de Expo.
- **Pendiente:** el bloque `apps/app` de `package-lock.json` todavía no contiene `expo-secure-store`. Debe regenerarse con npm; no se editó manualmente.
- `.env`, `.env.production` y otras variantes reales están ignoradas; solo se permiten ejemplos.
- Los ejemplos usan access tokens de 15 minutos y no contienen secretos reales.
- `deploy/backup.sh` usa `set -euo pipefail`, `umask 077`, clave mínima de 32 caracteres, archivos con permiso 600, retención y subida S3 opcional.
- El volcado PostgreSQL se cifra con OpenSSL AES-256-CBC, salt y PBKDF2 con 600 000 iteraciones.
- Las credenciales de `pg_dump` se resuelven dentro del contenedor para no exponerlas en sus argumentos.
- El smoke es loopback por defecto. Siempre se rechaza con `NODE_ENV=production`; un destino remoto exige HTTPS y confirmación doble.
- El seed demo exige PostgreSQL y loopback por defecto. Una base remota requiere confirmación explícita del hostname, además de rechazar `NODE_ENV=production`.

### Confirmaciones para entornos demo remotos

Estas protecciones no convierten una base productiva en un destino permitido. Solo deben usarse contra infraestructura desechable y aislada.

Smoke remoto:

```env
ALLOW_REMOTE_DEMO_SMOKE=true
DEMO_SMOKE_TARGET=<URL_HTTPS_EXACTA_DE_API_BASE_URL>
```

Seed remoto:

```env
ALLOW_REMOTE_DEMO_SEED=true
DEMO_SEED_DATABASE_HOST=<HOSTNAME_EXACTO_DE_DATABASE_URL>
```

Nunca se deben establecer estas variables para producción ni ejecutar seed/smoke contra datos reales.

## Datos demo

El seed crea o actualiza:

- `admin@melon.test`
- `cliente@melon.test`
- Contraseña común: `Demo1234!`

El smoke crea cuentas adicionales bajo `@melon.test` con la misma contraseña demo. Estas credenciales son públicas dentro del repositorio y solo son válidas para entornos temporales. No deben reutilizarse fuera de ese contexto.

## Validaciones pendientes: ninguna ejecutada en esta rama

| Validación | Estado |
|---|---|
| Regeneración del lockfile con npm | Pendiente |
| `npm audit` y actualización controlada de dependencias | Pendiente |
| `prisma validate` | Pendiente |
| Migraciones sobre PostgreSQL temporal | Pendiente |
| Typecheck de app y API | Pendiente |
| Jest | Pendiente |
| Build del API | Pendiente |
| ESLint | Pendiente |
| Expo export | Pendiente |
| Smoke dinámico de autenticación y reservas | Pendiente |
| Restauración real de un respaldo cifrado | Pendiente |
| Expo Go con QR, API y base temporal | Pendiente |

La compatibilidad de `Promise.allSettled` y cualquier otro detalle de tipos debe comprobarse con el typecheck real, no darse por aprobada por lectura estática.

## Secuencia recomendada para el segundo grupo

Ejecutar en una máquina desechable o entorno de desarrollo aislado, sin credenciales ni datos de producción.

### 1. Obtener el punto de entrega

```bash
git clone https://github.com/Dvargas2332/Appointments-Melon.git
cd Appointments-Melon
git checkout security/auth-hardening
git log --oneline main..security/auth-hardening
```

No fusionar con `main` hasta completar la revisión y recibir autorización.

### 2. Instalar y auditar dependencias

```bash
npm install
git diff -- package.json apps/app/package.json services/api/package.json package-lock.json
npm audit
```

Confirmar que `package-lock.json` incorpora `expo-secure-store` en el workspace `apps/app`. Revisar cualquier cambio de versiones antes de aceptarlo. Las actualizaciones de seguridad deben hacerse de forma controlada y repetir todas las validaciones posteriores.

### 3. Crear PostgreSQL efímero

El ejemplo usa el puerto local 55432 para reducir colisiones y solo publica en loopback:

```bash
docker run --name melon-security-demo \
  -e POSTGRES_USER=melon_demo \
  -e POSTGRES_PASSWORD=melon_demo_only \
  -e POSTGRES_DB=melon_demo \
  -p 127.0.0.1:55432:5432 \
  -d postgres:16
```

Copiar `services/api/.env.example` a `services/api/.env` y configurar como mínimo:

```env
DATABASE_URL="postgresql://melon_demo:melon_demo_only@127.0.0.1:55432/melon_demo?schema=public"
DIRECT_URL="postgresql://melon_demo:melon_demo_only@127.0.0.1:55432/melon_demo?schema=public"
NODE_ENV="development"
JWT_SECRET="<generar-un-secreto-local-largo-y-aleatorio>"
JWT_EXPIRES_IN="15m"
TRUST_PROXY_HOPS=0
```

No versionar este archivo.

### 4. Validar esquema, migraciones y datos demo

```bash
cd services/api
npx prisma validate
npx prisma migrate deploy
node scripts/seed-test-users.js
cd ../..
```

La migración debe aplicarse primero a una base vacía y después probarse también sobre una copia demo con `DeletionFeedback` histórico para verificar la anonimización. Nunca usar una copia productiva con PII para Expo Go o pruebas generales.

### 5. Ejecutar validaciones estáticas y unitarias

```bash
npm run typecheck
npm run lint
npm run api:build
npm --workspace services/api test -- --runInBand
```

Registrar comandos, versiones, resultados y fallos sin omitirlos. Corregir primero los errores de compilación antes de interpretar los resultados dinámicos.

### 6. Ejecutar API y smoke local

En una terminal:

```bash
npm run api:dev
```

Cuando `GET /health` responda, en otra terminal:

```bash
API_BASE_URL=http://127.0.0.1:3000 NODE_ENV=development \
  node services/api/scripts/smoke-local.js
```

El script incluye diez llamadas planificadas a `/auth/*`; añadir más llamadas sin revisar el rate limit puede producir falsos negativos.

### 7. Validar el paquete Expo

```bash
cd apps/app
npx expo export --platform all
cd ../..
```

Este paso sigue pendiente y no debe marcarse como superado hasta observar una salida exitosa real.

### 8. Levantar Expo Go con datos temporales

La base debe ser exclusivamente la creada en el paso 3. La API escucha en `0.0.0.0`; exponerla únicamente en una red local de confianza y con firewall limitado a esa red.

Crear `apps/app/.env` con la IP LAN de la máquina, no `localhost`:

```env
EXPO_PUBLIC_API_BASE_URL=http://<IP_LAN_DE_LA_MAQUINA>:3000
```

Desde `apps/app`:

```bash
npx expo start -c --lan
```

Abrir el QR con una versión de Expo Go compatible con SDK 54, en un teléfono conectado a la misma red. Probar registro, login, refresh, logout, reserva, cancelación, cambio de perfil, reautenticación y eliminación usando solo cuentas demo. No configurar OAuth con secretos reales en este entorno.

Al terminar:

```bash
docker rm -f melon-security-demo
```

Eliminar también los `.env` locales cuando ya no sean necesarios. No se generó ningún QR ni URL de Expo Go durante esta fase.

## Riesgos y decisiones que conserva el siguiente grupo

- El rate limiting en memoria no se comparte entre instancias y se reinicia con el proceso. Para despliegues con réplicas se necesita una solución distribuida.
- La rotación, detección de reutilización y revocación requieren pruebas de concurrencia reales, además de los casos unitarios y de humo.
- Los proveedores OAuth deben probarse con clientes demo propios, redirect URIs correctas y cuentas de prueba. Algunos flujos nativos pueden requerir development build en lugar de Expo Go.
- La migración de anonimización y las cascadas de borrado no se han aplicado a una base temporal.
- La restauración de respaldos cifrados no se ha ejercitado; un backup generado no garantiza recuperación hasta restaurarlo y verificarlo.
- La retención automática debe probarse con fechas controladas y sin datos reales.
- El comentario de baja está limitado a 300 caracteres en la UI y 500 en el API. Es una diferencia de producto, no una ampliación insegura del backend.
- No se ha completado una revisión de dependencias ni se puede declarar la rama libre de vulnerabilidades.
- La revisión estática no sustituye pruebas de autorización, concurrencia, dispositivo, red, restauración ni regresión funcional.

## Criterios para cerrar la revisión

1. Lockfile coherente, instalación limpia y auditoría revisada.
2. Prisma validado y migraciones aplicadas con éxito sobre PostgreSQL efímero.
3. Typecheck, lint, build y Jest ejecutados con resultados registrados.
4. Smoke completado, incluidos rotación, reutilización, revocación y logout.
5. Expo export completado y Expo Go probado contra la base temporal.
6. Restauración de respaldo verificada en un entorno aislado.
7. Riesgos residuales aceptados o corregidos explícitamente.
8. Autorización expresa antes de crear PR, fusionar o desplegar.
