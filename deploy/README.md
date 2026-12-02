# Despliegue del backend en AWS

El backend corre completo en un solo servidor: API, PostgreSQL y HTTPS. No usa RDS ni balanceadores.

```
Internet → Caddy (80/443) → API (3000)
                          ↘ PostgreSQL (solo red interna)
```

## 1. Instancia

- EC2 con Ubuntu 24.04, `t4g.small` (2 GB) y 20 GB de disco.
- Security Group:
  - `22` desde tu IP.
  - `80` y `443` desde `0.0.0.0/0`.
  - El puerto `3000` **no** se abre.
- Elastic IP asociada a la instancia.

## 2. DNS

Crea un registro `A` para el dominio de la API, por ejemplo `api.melon.app`, apuntando a la Elastic IP. Espera a que propague antes de levantar Caddy: el certificado se pide en el primer arranque.

## 3. Preparar el servidor

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER
```

Cierra la sesión SSH y vuelve a entrar para aplicar el grupo.

## 4. Código y entorno

```bash
git clone https://github.com/Dvargas2332/Appointments-Melon.git
cd Appointments-Melon
cp services/api/.env.production.example services/api/.env.production
nano services/api/.env.production
```

Completa como mínimo:

- `DOMAIN`: `api.melon.app`
- `POSTGRES_PASSWORD` y el mismo valor dentro de `DATABASE_URL`
- `JWT_SECRET`: cadena larga y aleatoria
- `CORS_ORIGINS`: `https://api.melon.app`
- Credenciales de Google si ya las tienes

## 5. Levantar

```bash
docker compose --env-file services/api/.env.production -f docker-compose.prod.yml up -d --build
```

El servicio `migrate` aplica las migraciones y termina; después arranca la API y Caddy pide el certificado.

## 6. Comprobar

```bash
curl https://api.melon.app/health
curl https://api.melon.app/legal/privacy
```

La segunda debe devolver la política de privacidad.

## 7. Apuntar la app al backend

En `apps/app/.env` y en el perfil `production` de `eas.json`:

```env
EXPO_PUBLIC_API_BASE_URL=https://api.melon.app
EXPO_PUBLIC_LEGAL_BASE_URL=https://api.melon.app
```

## 8. Respaldos

Respaldo diario de la base a un archivo comprimido:

```bash
docker compose --env-file services/api/.env.production -f docker-compose.prod.yml \
  exec -T db pg_dump -U melon melon_db | gzip > ~/melon-$(date +%F).sql.gz
```

Puedes dejarlo en un cron y subir el archivo a S3 (5 GB gratuitos) o conservar los últimos 7 días en el servidor.

Restaurar:

```bash
gunzip -c ~/melon-2026-12-02.sql.gz | \
  docker compose --env-file services/api/.env.production -f docker-compose.prod.yml \
  exec -T db psql -U melon -d melon_db
```

## Notas

- Cambiar cualquier variable: edita `.env.production` y ejecuta `docker compose ... up -d`.
- Ver registros: `docker compose ... logs -f api`.
- Actualizar el código: `git pull` y repite el `up -d --build`.
- El certificado se renueva solo; los datos de Caddy viven en el volumen `caddy_data`.
