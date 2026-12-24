# Publicar Melon en Google Play

Lista de lo que falta y lo que ya está listo. El objetivo es publicar **Android** primero.

## Estado al 23 de diciembre de 2026

| Requisito | Estado |
|---|---|
| Paquete `com.melon.miapp`, versión `1.1.0`, `versionCode` 1 | Listo y verificado en el manifiesto del AAB |
| Build AAB de producción | **Hecho**: firmado con upload key `melon-upload`, 49.6 MB, minSdk 24 / targetSdk 36 |
| SHA-256 del AAB subido | `0F1659771F3A3B5B98CD30BC5C8C70B03C2D80FBF8A0FA8D918848EF7F747A10` |
| Icono, splash e icono adaptativo | Reemplazados los placeholders por arte real de Melon; regenerables con `apps/app/store-assets/make_store_assets.py --update-app` |
| Backend público con HTTPS | **Hecho**: AWS EC2 + Cloudflare Tunnel; API en `https://melon-api.kazehanacloud.com` |
| Términos, privacidad y eliminación | **Publicados** en `/legal/terms`, `/legal/privacy` y `/legal/deletion` |
| Eliminación dentro de la app | Funciona (Información → Eliminar cuenta) |
| Aceptación de términos al registrarse / login social | Implementada y registrada en la base |
| Cuenta de Google Play Developer | Kazehanacloud (cuenta personal), app Melon `4975698764447189833` |
| Contenido de la app | **10/10 completado** (privacidad, acceso, anuncios, IARC, audiencia, safety, etc.) |
| Ficha Predeterminada de Play Store | **Hecha**: textos ES-419 e inglés (en-IN), icono, gráfico y 4 capturas Android reales |
| Categoría y contacto | Productividad; correo público ya guardado |
| Datos de seguridad | **Completado**: 8 tipos de datos guardados y enviados a revisión |
| Cuenta de comercio / perfil público | **Hecho con autorización del titular**: perfil de pagos existente vinculado. Nombre público Melon, giro Otros, correo de soporte `vargas.almengor@gmail.com`, descriptor de tarjeta `MELON` |
| Configuración de la app | **13/13 pasos completados** en el panel de control |
| Precio | **Gratis / Sin coste** guardado el 23 dic 2026; el AAB no tiene compras ni suscripciones activas |
| Envío a revisión | **Hecho**: 16 cambios enviados a Google (“Cambios en revisión”); incluye ficha, contenido, seguridad de datos, precio y lanzamiento de prueba cerrada. La revisión suele tardar hasta 7 días |
| Prueba interna | **Activa**: Melon 1.1.0 (1) publicado; lista `Equipo Melon - prueba interna` con 1 cuenta |
| Prueba cerrada Alpha | **Lanzamiento creado con el mismo AAB y enviado a revisión**: disponibles 178 países/regiones; lista `Equipo Melon - prueba cerrada` con 1 cuenta (el titular). Aún no cumple los 12 testers ni los 14 días |
| AAB instalado y probado | **Hecho en emulador Android 15**: instalación con bundletool, login de negocio, agenda y datos reales de la API de producción |
| Dispositivo Android físico | Pendiente de instalación por el usuario con el enlace de prueba interna |
| Declaración de comerciante de la UE | Pendiente (aviso de Play, fecha límite feb 2027) |

### Lo que falta para publicar

1. **Esperar la revisión de Google.** El 23 dic 2026 Play aceptó los 16 cambios y los pasó a “Cambios en revisión” tras las comprobaciones rápidas. No reenviar ni duplicar mientras esté en curso.
2. **Testers de la prueba cerrada.** La lista cerrada solo contiene por ahora la cuenta del titular. Añadir en **Prueba cerrada → Alpha → Testers** un grupo o lista con **12 cuentas de Google reales** que acepten la invitación y se mantengan en la prueba sin interrupción durante **14 días**. El usuario indicó que todavía no dispone de esos 12 testers.
3. **Producción.** Cuando se cumpla lo anterior, responder las preguntas de la solicitud de acceso a producción. No se debe solicitar antes de tiempo.
4. **Correo de revisión / cuentas de prueba.** Están declaradas en Acceso a la app: `demo.negocio@melon.test` y `demo.cliente@melon.test`. La contraseña no se guarda en este documento ni en el repositorio.

### Recursos de la ficha

- `apps/app/store-assets/icon-512.png`: icono de la tienda, 512×512.
- `apps/app/store-assets/feature-graphic-1024x500.png`: gráfico destacado.
- `apps/app/store-assets/screenshot-1-negocios.png`: directorio público, 1080×1920.
- `apps/app/store-assets/screenshot-2-servicios.png`: ficha de Demo Peluquería, 1080×1920.
- `apps/app/store-assets/screenshot-3-agenda.png`: agenda real del negocio con citas, 1080×1920.
- `apps/app/store-assets/screenshot-4-ingreso.png`: inicio de sesión de Melon, 1080×1920.
- El AAB final usado en Play está en `C:\Users\varga\Desktop\acces Melon\melon-1.1.0.aab` (no se versiona por tamaño).

### Notas del lanzamiento interno

- El canal interno quedó **Activo** con la última versión `Melon 1.1.0 (1) - prueba interna`.
- Mientras la ficha esté en revisión, Play muestra el nombre temporal `com.melon.miapp (unreviewed)` a los testers internos.
- Las dos advertencias de Play no bloquean la publicación: no había testers al crear la versión y no se aportó archivo de desofuscación porque R8/ProGuard no está habilitado.
- El enlace de invitación del canal es privado y se obtiene en **Probar y publicar → Prueba interna → Testers → Copiar enlace**. No debe publicarse en el repositorio.

## Historia del despliegue inicial (referencia)

La cuenta personal nueva necesita 12 testers durante 14 días antes de producción. El backend y la ficha ya están listos; los pasos manuales que siguen son la guía original y se conservan como referencia.

## 1. Cuenta de desarrollador

1. Crear cuenta en [play.google.com/console](https://play.google.com/console) y pagar los 25 USD.
2. Completar la verificación de identidad (puede tardar días).
3. Si la cuenta es personal y nueva, Play exige **12 testers durante 14 días** en prueba cerrada antes de producción. Planifica tres semanas.

## 2. Backend antes del build

El build de Play no puede apuntar a la red local ni a una IP vieja.

1. Seguir `deploy/README.md` para desplegar en AWS.
2. Verificar `https://api.tudominio.com/health`.
3. Verificar las páginas legales:
   - `https://api.tudominio.com/legal/privacy`
   - `https://api.tudominio.com/legal/terms`
   - `https://api.tudominio.com/legal/deletion`
4. En `apps/app/.env` y en `eas.json` (perfil `production`):

```env
EXPO_PUBLIC_API_BASE_URL=https://api.tudominio.com
EXPO_PUBLIC_LEGAL_BASE_URL=https://api.tudominio.com
```

## 3. Build y subida

```bash
npx eas-cli login
npx eas-cli build -p android --profile production
npx eas-cli submit -p android
```

- El build de producción genera un **AAB**, que es lo que Play acepta.
- Usa **Play App Signing**; conserva la keystore que genera EAS.
- Si no configuras la cuenta de servicio para `submit`, descarga el AAB y súbelo a mano en la consola.

## 4. Ficha de la tienda

| Elemento | Especificación |
|---|---|
| Nombre | Máximo 30 caracteres |
| Descripción corta | Máximo 80 caracteres |
| Descripción completa | Máximo 4000 caracteres |
| Icono | PNG 512 × 512 |
| Gráfico destacado | PNG o JPG 1024 × 500 |
| Capturas de teléfono | Mínimo 2, tomadas en Android |
| Categoría | Estilo de vida o Productividad |
| Precio | Gratis |
| Anuncios | No |

Texto base para la descripción corta:

> Reserva citas en peluquerías, barberías, spas y consultorios cerca de ti.

## 5. Acceso para revisores

Como el login social todavía puede no estar configurado, deja cuentas de prueba:

- Cliente: correo y contraseña de prueba.
- Negocio: correo y contraseña con un negocio y al menos un servicio cargado.

En la consola: **Contenido de la app → Acceso a la aplicación**. Sin esto, la revisión puede rechazarse.

## 6. Seguridad de los datos

Borrador para el formulario de Play:

| Dato | ¿Se recoge? | ¿Se comparte? | Uso |
|---|---|---|---|
| Nombre | Sí | No | Cuenta y perfil |
| Correo | Sí | No | Cuenta, acceso y avisos |
| Teléfono | Sí, opcional | No | Contacto y preferencias |
| Dirección del negocio | Sí, si es negocio | Sí, visible en la ficha pública | Mostrar el local |
| Fotos (logo) | Sí, opcional | Sí, visible en la ficha pública | Identificar el negocio |
| Citas y notas | Sí | No | Gestión de la agenda |
| Ubicación | No se envía al servidor | No | Se procesa en el dispositivo para ordenar negocios cercanos |
| Calendario | No se envía al servidor | No | Se escriben eventos en el calendario del teléfono si el usuario lo pide |
| Pagos | No | No | La app no procesa pagos |
| Publicidad | No | No | No hay anuncios ni rastreadores |

Prácticas de seguridad que puedes declarar:

- Datos cifrados en tránsito (HTTPS).
- Eliminación de cuenta disponible en la app y por web.
- No se venden datos personales.

## 7. Permisos que hay que justificar

| Permiso | Motivo |
|---|---|
| Ubicación aproximada y precisa | Mostrar negocios cerca y completar país/región. Se procesa en el dispositivo |
| Calendario (lectura y escritura) | Guardar y actualizar las citas en la agenda del teléfono, solo cuando el usuario pulsa Sincronizar |
| Fotos / imágenes | Elegir el logo del negocio |

No se solicita cámara ni micrófono.

## 8. Clasificación de contenido

- No es una app infantil.
- Sin violencia, apuestas, contenido sexual ni compras dentro de la app.
- Público objetivo: 18+ para negocios; 13+ para clientes.

## 9. Prueba cerrada

1. Sube el primer AAB a **Prueba interna** y verifica instalación, registro, reserva, notificaciones y calendario en un Android real.
2. Pasa a **Prueba cerrada** con los 12 testers si tu cuenta lo exige.
3. Solo después solicita producción.

## Pendientes técnicos antes de enviar

- [ ] API desplegada en AWS con dominio y HTTPS.
- [ ] Páginas legales publicadas y sin 404.
- [ ] `EXPO_PUBLIC_API_BASE_URL` y `EXPO_PUBLIC_LEGAL_BASE_URL` apuntando al dominio.
- [ ] Android probado con el AAB real.
- [ ] Cuentas de prueba cargadas en la consola.
- [ ] Capturas tomadas en Android.
- [ ] Credenciales de Google OAuth (opcional; si no, el revisor usa correo y contraseña).

> Los textos legales son un borrador técnico alineado con lo que hace la app. Antes de publicar, conviene que un abogado los revise para tu jurisdicción.
