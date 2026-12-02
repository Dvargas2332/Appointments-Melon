# Melon

Agenda de citas para negocios que trabajan con reservas: peluquerías, barberías, spas, clínicas y consultorios. El negocio publica sus servicios y horarios; el cliente reserva en tiempo real desde la app o desde el directorio público, sin llamadas ni mensajes.

Una misma cuenta puede usarse como **cliente** (reservar) o como **negocio** (administrar la agenda).

> Estado actual: prototipo funcional en local, probado con Expo Go. Las limitaciones conocidas están al final.

---

## Características

### Cliente

- **Directorio público sin cuenta**: cualquier persona puede ver los locales, su información y sus servicios. Reservar sí requiere iniciar sesión.
- **Reserva en cuatro pasos**: servicio, día, hora y nota opcional, con disponibilidad calculada en tiempo real.
- **Mis citas**: próximas y pasadas, filtro por prioridad y cancelación.
- **Calendario del teléfono**: las citas se crean, actualizan y eliminan como eventos del calendario del dispositivo.
- **Perfil y notificaciones**: edición de datos, campana con avisos y preferencias de canal (app, correo, SMS).

### Negocio

- **Agenda del día**: confirmar, completar o cancelar citas, con actualización periódica.
- **Servicios**: nombre, duración y precio; activar o desactivar.
- **Horario**: reglas por día de la semana y cierres puntuales por fecha.
- **Datos del negocio**: logo, categoría, dirección, moneda y zona horaria.

### Plataforma

- Sesión con **JWT + refresh token**, contraseñas con **bcrypt**.
- Validación de entrada con **Zod** y errores 400 consistentes.
- Reservas sin doble cupo: transacción **serializable** con reintento ante conflictos.
- Avisos internos para ambas partes: nueva reserva, confirmación y cancelación.
- Diseño unificado tipo iOS, con paleta verde y componentes compartidos.

---

## Stack

![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)

| Capa | Tecnología |
|---|---|
| App | Expo SDK 54 · React Native 0.81 · TypeScript |
| API | NestJS · TypeScript |
| Base de datos | PostgreSQL · Prisma 5 |
| Autenticación | JWT propio · OAuth 2.0 (Google con canje en el servidor) |
| Calendario | expo-calendar (eventos del dispositivo) |
| Monorepo | npm workspaces |

---

## Estructura

```
melon-monorepo/
├── apps/
│   └── app/                 # App Expo (cliente y negocio)
│       ├── src/screens/     # Pantallas y hojas modales
│       ├── src/components/  # Componentes compartidos
│       ├── src/api/         # Cliente tipado de la API
│       └── src/styles/      # Tema y estilos compartidos
├── services/
│   └── api/                 # API NestJS
│       ├── src/modules/     # Controladores y guards
│       ├── src/services/    # Lógica de negocio
│       ├── prisma/          # Esquema y migraciones
│       └── nginx/legal/     # Términos y privacidad
├── docs/                    # Arquitectura
└── package.json             # Workspace raíz
```

---

## Requisitos

- Node.js 20 o superior
- npm 10 o superior
- PostgreSQL 14 o superior (local o Supabase)
- Expo Go en el teléfono para probar la app

---

## Puesta en marcha

### 1. Dependencias

```bash
npm install
```

### 2. Base de datos local

Si no tienes PostgreSQL instalado, puedes levantarlo con Docker:

```bash
docker run --name melon-db \
  -e POSTGRES_USER=melon \
  -e POSTGRES_PASSWORD=melon_dev_password \
  -e POSTGRES_DB=melon_db \
  -p 5432:5432 -d postgres:16
```

### 3. Variables de entorno

```bash
cp services/api/.env.example services/api/.env
```

Como mínimo, completa en `services/api/.env`:

```env
DATABASE_URL="postgresql://melon:melon_dev_password@localhost:5432/melon_db?schema=public"
JWT_SECRET="una-cadena-larga-y-aleatoria"
CORS_ORIGINS="http://localhost:8081"
```

### 4. Esquema y migraciones

```bash
npm run prisma:generate
npm run prisma:migrate
```

### 5. API

```bash
npm run api:dev
```

La API queda en `http://localhost:3000` y expone `GET /health`.

### 6. App

Crea `apps/app/.env` con la URL de la API:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
```

```bash
npm run app:dev
```

Para probar en el teléfono con Expo Go, usa la IP de tu PC en la red local, no `localhost`:

```env
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.50:3000
```

La API debe escuchar en `0.0.0.0` y el teléfono estar en la misma red Wi-Fi. Después escanea el QR de Expo Go.

---

## Inicio de sesión con Google

El canje del código se hace en la API, de modo que el `client_secret` nunca viaja en la app.

**API** (`services/api/.env`):

```env
OAUTH_GOOGLE_CLIENT_ID=""
OAUTH_GOOGLE_CLIENT_SECRET=""
```

**App** (`apps/app/.env`):

```env
EXPO_PUBLIC_OAUTH_GOOGLE_CLIENT_ID=""
```

En Google Cloud Console, el cliente OAuth debe ser de tipo **Aplicación web** y tener como URI de redirección:

```
http://localhost:8081/oauth
```

Apple, Facebook y X requieren además el intercambio del código en el servidor y un development build; todavía no están conectados.

---

## Scripts

Desde la raíz del monorepo:

| Comando | Descripción |
|---|---|
| `npm run api:dev` | API en modo desarrollo |
| `npm run api:build` | Compila la API |
| `npm run api:start` | API compilada en producción |
| `npm run app:dev` | Servidor de Expo |
| `npm run app:android` | Abre la app en Android |
| `npm run app:ios` | Abre la app en iOS |
| `npm run prisma:generate` | Genera el cliente de Prisma |
| `npm run prisma:migrate` | Aplica migraciones |
| `npm run typecheck` | Typecheck de todos los workspaces |
| `npm run lint` | Lint de todos los workspaces |

---

## Pruebas

```bash
# Pruebas unitarias de la API
npm --workspace services/api test

# Typecheck de app y API
npm run typecheck
```

El script `services/api/scripts/smoke-local.js` recorre el flujo completo contra una API local: registro, negocio, servicios, disponibilidad, reserva, confirmación y cancelación.

---

## Estado del proyecto

Lo que ya funciona de punta a punta en local:

- Directorio público, reserva, panel del negocio, agenda, servicios y horarios.
- Notificaciones dentro de la app y preferencias guardadas por usuario.
- Sincronización con el calendario del teléfono.
- Inicio de sesión con correo y contraseña; Google listo a falta de las credenciales.

Pendiente:

- **Correo y SMS**: la preferencia se guarda, pero el envío requiere conectar un proveedor (SMTP/Resend y Twilio). Las notificaciones push necesitan un development build.
- **Apple, Facebook y X**: falta el canje del código en el servidor y, en Apple, la cuenta de desarrollador.
- **Publicación**: builds de tienda pendientes; el plan es Android primero y alojamiento en AWS.
- **Logos**: hoy se guardan como data URI en la base; conviene moverlos a almacenamiento de objetos.

---

## Seguridad

- Los secretos viven en `.env`, fuera del control de versiones.
- Las contraseñas se almacenan con bcrypt; nunca se devuelven en las respuestas.
- Las reservas se validan dentro de una transacción serializable para evitar dobles cupos.
- Los endpoints de negocio verifican la propiedad del recurso.
- La app no contiene secretos de proveedores: solo identificadores públicos.

---

## Documentación

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): capas, entidades y flujo de una reserva.
- [`docs/PLAY_STORE.md`](docs/PLAY_STORE.md): checklist de publicación en Google Play, permisos y seguridad de los datos.
- [`deploy/README.md`](deploy/README.md): despliegue del backend en AWS con Docker, HTTPS y respaldos.

---

## Autor

**Diego Alonso Vargas Almengor**

- GitHub: [@Dvargas2332](https://github.com/Dvargas2332)
- LinkedIn: [Diego Vargas](https://www.linkedin.com/in/diego-vargas-almengor-5ba024240/)
- Correo: vargas.almengor@gmail.com

---

## Licencia

Propietaria. **© 2025-2026 Diego Alonso Vargas Almengor. Todos los derechos reservados.**

No se concede permiso para usar, copiar, modificar ni distribuir este código sin autorización escrita. Para usos comerciales se requiere un acuerdo previo.

Consulta [`LICENSE`](LICENSE) para los términos completos.
