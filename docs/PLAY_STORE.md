# Publicar Melon en Google Play

Lista de lo que falta y lo que ya está listo. El objetivo es publicar **Android** primero.

## Estado

| Requisito | Estado |
|---|---|
| Paquete `com.melon.miapp` y `versionCode` | Listo en `app.json` |
| Build AAB con EAS | Configurado en `eas.json` |
| Icono, splash e icono adaptativo | Listos en `assets/` |
| Términos y privacidad | Escritos; faltan publicar con dominio |
| Página de eliminación de cuenta | Creada en `legal/deletion.html`; falta publicar |
| Eliminación dentro de la app | Funciona (Información → Eliminar cuenta) |
| Aceptación de términos al registrarse | Implementada y registrada en la base |
| Aceptación en el login social | Implementada con casilla |
| Backend público con HTTPS | Pendiente: desplegar en AWS |
| Cuenta de Google Play Developer | Pendiente (25 USD, verificación) |
| Android físico para probar | Pendiente |
| Ficha de la tienda | Pendiente (textos y capturas) |
| Seguridad de los datos | Borrador en este documento |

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
