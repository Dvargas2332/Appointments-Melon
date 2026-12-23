# Despliegue y respaldos de Melon

## Arquitectura

```text
Internet → Caddy (80/443) → API (3000)
                          ↘ Supabase PostgreSQL (gestionado, TLS)
```

La base de datos ya no es un contenedor local: el compose de producción solo levanta `migrate`, `api` y `caddy` y usa el proyecto Supabase `melon-mobile`.

## Preparación

- Ubuntu 24.04, Docker y Docker Compose.
- Security Group: SSH solo desde la IP administrativa; 80/443 públicos; 3000 y 5432 cerrados.
- Dominio con registro A hacia la instancia; Caddy obtiene y renueva el certificado.
- Volúmenes EBS cifrados con KMS. La clave y los respaldos deben tener políticas de acceso separadas de las credenciales de la aplicación.

```bash
git clone https://github.com/Dvargas2332/Appointments-Melon.git
cd Appointments-Melon
cp services/api/.env.production.example services/api/.env.production
```

Configura `DOMAIN`, `DATABASE_URL` (pooler de transacciones, puerto 6543), `DIRECT_URL` (pooler de sesiones, puerto 5432, usado por Prisma para migrar), `CORS_ORIGINS`, `TRUST_PROXY_HOPS=1`, un `JWT_SECRET` aleatorio de al menos 32 caracteres y `JWT_EXPIRES_IN=15m`. No versiones `.env.production`.

```bash
docker compose --env-file services/api/.env.production -f docker-compose.prod.yml up -d --build
curl --fail https://api.example.com/health
```

## App

Configura en EAS, nunca una IP rígida en `eas.json`:

```text
EXPO_PUBLIC_API_BASE_URL=https://api.example.com
EXPO_PUBLIC_LEGAL_BASE_URL=https://api.example.com
```

Los builds de producción rechazan URLs HTTP o ausentes.

## Respaldos cifrados

Con Supabase, usa los respaldos gestionados del proyecto (Supabase Dashboard → Database → Backups). El script siguiente corresponde al PostgreSQL propio/local y no forma parte del compose de producción con Supabase.

`deploy/backup.sh` genera un dump PostgreSQL en formato custom y lo cifra con AES-256 y PBKDF2 antes de escribir el archivo final. Usa `umask 077`, permisos 600 y retención local de 30 días. La clave debe estar en un gestor de secretos o en un archivo de entorno accesible solo por el usuario de respaldo; no en el repositorio ni en el entorno de la API.

```bash
sudo install -d -m 700 /var/backups/melon
export BACKUP_ENCRYPTION_KEY='clave-independiente-larga-y-aleatoria'
export BACKUP_DIR=/var/backups/melon
export RETENTION_DAYS=30
bash deploy/backup.sh
```

Para copia externa opcional, configura `BACKUP_S3_URI=s3://bucket-ruta`. El bucket debe bloquear acceso público, usar cifrado, versionado y una regla de ciclo de vida que elimine versiones antiguas a los 30 días. Con KMS, restringe `kms:Decrypt` al rol de restauración.

Programa el script con un timer de systemd o cron y supervisa que termine correctamente. Un respaldo no se considera válido hasta comprobar su restauración.

## Restauración

Detén la API y restaura sobre una base vacía de recuperación. No pruebes sobre producción:

```bash
export BACKUP_ENCRYPTION_KEY='la-clave-del-respaldo'
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass env:BACKUP_ENCRYPTION_KEY -in /var/backups/melon/ARCHIVO.pgdump.enc \
  | docker compose --env-file services/api/.env.production -f docker-compose.prod.yml \
      exec -T db pg_restore -U melon -d melon_db_restore --clean --if-exists --no-owner --no-privileges
```

Verifica conteos y una lectura de la aplicación en un entorno aislado. Las eliminaciones de cuentas pueden permanecer en copias cifradas hasta que caduquen; tras una restauración por desastre deben reaplicarse las solicitudes de borrado registradas durante la ventana cubierta por la copia.

## Operación

- Revisa `docker compose ... logs -f api` sin registrar tokens ni contenido sensible.
- Ejecuta las migraciones antes de iniciar la API nueva.
- Mantén CORS, OAuth y secretos fuera de Git.
- El rate limiting de aplicación es por instancia; si se escala horizontalmente, sustitúyelo por un almacén compartido.
