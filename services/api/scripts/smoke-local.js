/**
 * Prueba de humo contra una API local aislada.
 * Uso: node scripts/smoke-local.js (API en http://localhost:3000)
 *
 * Usa únicamente cuentas demo y temporales. No ejecutar contra producción.
 * Una API demo remota exige ALLOW_REMOTE_DEMO_SMOKE=true y
 * DEMO_SMOKE_TARGET con exactamente la misma URL normalizada de API_BASE_URL.
 */

const rawBase = process.env.API_BASE_URL || "http://localhost:3000";
const BASE = rawBase.replace(/\/+$/, "");
let target;
try {
  target = new URL(BASE);
} catch {
  throw new Error("API_BASE_URL debe ser una URL absoluta válida");
}

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const isLoopback = loopbackHosts.has(target.hostname.toLowerCase());
if (!["http:", "https:"].includes(target.protocol)) {
  throw new Error("La prueba de humo solo admite URLs HTTP o HTTPS");
}
if (process.env.NODE_ENV === "production") {
  throw new Error("La prueba de humo está prohibida con NODE_ENV=production");
}
if (!isLoopback && target.protocol !== "https:") {
  throw new Error("Una API demo remota debe usar HTTPS");
}
if (
  !isLoopback &&
  (process.env.ALLOW_REMOTE_DEMO_SMOKE !== "true" || process.env.DEMO_SMOKE_TARGET !== BASE)
) {
  throw new Error(
    "Confirma explícitamente la API demo remota con ALLOW_REMOTE_DEMO_SMOKE=true y DEMO_SMOKE_TARGET igual a API_BASE_URL",
  );
}

const DEMO = {
  businessEmail: "demo.negocio@melon.test",
  clientEmail: "demo.cliente@melon.test",
  password: "Demo1234!",
};

const results = [];
let failures = 0;

function check(label, condition, detail) {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ ok, label, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? `\n        ${detail}` : ""}`);
}

async function call(path, { method = "GET", token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function ensureAccount(kind, email, name) {
  const path = kind === "business" ? "/users/business" : "/users/client";
  const body = { name, email, password: DEMO.password, acceptedTerms: true };
  if (kind === "business") body.role = "BUSINESS_OWNER";

  const created = await call(path, { method: "POST", body });
  if (created.status === 201) {
    check(`crear cuenta ${kind}`, true);
  } else if (created.status === 400 && /ya existe/i.test(String(created.data?.message))) {
    check(`reutilizar cuenta ${kind} existente`, true);
  } else {
    check(`crear cuenta ${kind}`, false, JSON.stringify(created.data));
  }

  const login = await call("/auth/login", {
    method: "POST",
    body: { email, password: DEMO.password, kind },
  });
  const valid = login.status === 201 && !!login.data?.token && !!login.data?.refreshToken;
  check(`login ${kind} devuelve access y refresh`, valid, JSON.stringify(login.data));
  return valid ? login.data : null;
}

function tomorrowIso() {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function checkSessionSecurity() {
  const stamp = Date.now();
  const rotation = await ensureAccount("client", `auth.rotation.${stamp}@melon.test`, "Prueba Rotación");
  if (rotation) {
    const rotated = await call("/auth/refresh", {
      method: "POST",
      body: { refreshToken: rotation.refreshToken },
    });
    check(
      "refresh rota access y refresh",
      rotated.status === 201 &&
        !!rotated.data?.token &&
        !!rotated.data?.refreshToken &&
        rotated.data.refreshToken !== rotation.refreshToken,
      JSON.stringify(rotated.data),
    );

    const reused = await call("/auth/refresh", {
      method: "POST",
      body: { refreshToken: rotation.refreshToken },
    });
    check("reutilizar el refresh anterior es rechazado", reused.status === 401, `status=${reused.status}`);

    const afterReuse = await call("/users/me", { token: rotated.data?.token });
    check("la reutilización revoca el access rotado", afterReuse.status === 401, `status=${afterReuse.status}`);
  }

  const logoutSession = await ensureAccount("client", `auth.logout.${stamp}@melon.test`, "Prueba Logout");
  if (logoutSession) {
    const logout = await call("/auth/logout", { method: "POST", token: logoutSession.token });
    check("logout revoca la sesión actual", logout.status === 201 && logout.data?.ok === true, JSON.stringify(logout.data));

    const afterLogout = await call("/users/me", { token: logoutSession.token });
    check("el access deja de funcionar después del logout", afterLogout.status === 401, `status=${afterLogout.status}`);

    const refreshAfterLogout = await call("/auth/refresh", {
      method: "POST",
      body: { refreshToken: logoutSession.refreshToken },
    });
    check(
      "el refresh deja de funcionar después del logout",
      refreshAfterLogout.status === 401,
      `status=${refreshAfterLogout.status}`,
    );
  }
}

async function main() {
  console.log(`\nPrueba de humo contra ${BASE}\n`);

  const businessSession = await ensureAccount("business", DEMO.businessEmail, "Demo Negocio");
  const clientSession = await ensureAccount("client", DEMO.clientEmail, "Demo Cliente");
  if (!businessSession || !clientSession) {
    console.log("\nNo se pudo iniciar sesión; se corta la prueba.");
    process.exit(1);
  }
  const businessToken = businessSession.token;
  const clientToken = clientSession.token;

  const me = await call("/users/me", { token: clientToken });
  check("GET /users/me devuelve kind", me.data?.kind === "client", JSON.stringify(me.data));
  check(
    "GET /users/me no devuelve el hash de la contraseña",
    me.data && !("password" in me.data),
    JSON.stringify(Object.keys(me.data ?? {})),
  );

  const forgot = await call("/auth/forgot-password", {
    method: "POST",
    body: { email: DEMO.clientEmail },
  });
  check("forgot-password no revela si el correo existe", forgot.data && !("userExists" in forgot.data));

  await checkSessionSecurity();

  // Negocio
  const mine = await call("/businesses/mine", { token: businessToken });
  let business = Array.isArray(mine.data) ? mine.data[0] : null;

  if (!business) {
    const created = await call("/businesses", {
      method: "POST",
      token: businessToken,
      body: {
        name: "Demo Peluquería",
        category: "Peluquería",
        timezone: "UTC",
        address: "Calle Demo 123",
      },
    });
    check("crear negocio", created.status === 201 && !!created.data?.id, JSON.stringify(created.data));
    business = created.data;
  } else {
    check("reutilizar negocio existente", true);
  }

  if (!business?.id) {
    console.log("\nSin negocio no se puede seguir.");
    process.exit(1);
  }
  const businessId = business.id;

  // Servicio
  const services = await call(`/businesses/${businessId}/services?all=1`, { token: businessToken });
  let service = Array.isArray(services.data) ? services.data.find((item) => item.isActive) : null;

  if (!service) {
    const created = await call(`/businesses/${businessId}/services`, {
      method: "POST",
      token: businessToken,
      body: { name: "Corte de cabello", durationMin: 45, price: 5000 },
    });
    check("crear servicio", created.status === 201 && !!created.data?.id, JSON.stringify(created.data));
    service = created.data;
  } else {
    check("reutilizar servicio existente", true);
  }
  if (!service?.id) {
    console.log("\nSin servicio no se puede seguir.");
    process.exit(1);
  }

  const updatedService = await call(`/businesses/${businessId}/services/${service.id}`, {
    method: "PATCH",
    token: businessToken,
    body: { price: 5500 },
  });
  check("editar precio del servicio", updatedService.data?.price === 5500, JSON.stringify(updatedService.data));

  check(
    "el negocio tiene una moneda ISO de 3 letras",
    /^[A-Z]{3}$/.test(String(business.currency ?? "")),
    JSON.stringify(business.currency),
  );

  // Horario semanal
  const week = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: "09:00",
    endTime: "18:00",
  }));
  const rules = await call(`/businesses/${businessId}/rules`, {
    method: "PUT",
    token: businessToken,
    body: week,
  });
  check("guardar horario semanal (7 días)", Array.isArray(rules.data) && rules.data.length === 7, JSON.stringify(rules.data));

  const duplicate = await call(`/businesses/${businessId}/rules`, {
    method: "PUT",
    token: businessToken,
    body: [
      { dayOfWeek: 3, startTime: "09:00", endTime: "13:00" },
      { dayOfWeek: 3, startTime: "14:00", endTime: "18:00" },
    ],
  });
  check(
    "un horario inválido responde 400 (no 500)",
    duplicate.status === 400,
    `status=${duplicate.status} body=${JSON.stringify(duplicate.data)}`,
  );

  // Disponibilidad y reserva
  const date = tomorrowIso();
  const availability = await call(
    `/businesses/${businessId}/availability?date=${date}&serviceId=${service.id}`,
  );
  const slots = Array.isArray(availability.data?.slots) ? availability.data.slots : [];
  check(`hay horarios libres el ${date}`, slots.length > 0, JSON.stringify(availability.data));

  if (!slots.length) {
    console.log("\nSin horarios no se puede reservar; se corta la prueba.");
    process.exit(1);
  }

  const slot = slots[0];
  const booked = await call("/appointments", {
    method: "POST",
    token: clientToken,
    body: {
      businessId,
      serviceId: service.id,
      startAt: slot.startAt,
      customerNote: "Reserva de prueba",
    },
  });
  check("cliente reserva un horario", booked.status === 201 && booked.data?.status === "BOOKED", JSON.stringify(booked.data));
  const appointmentId = booked.data?.id;

  const conflict = await call("/appointments", {
    method: "POST",
    token: clientToken,
    body: { businessId, serviceId: service.id, startAt: slot.startAt },
  });
  check(
    "el mismo horario no se puede reservar dos veces",
    conflict.status === 400,
    `status=${conflict.status} body=${JSON.stringify(conflict.data)}`,
  );

  const agenda = await call(`/appointments?businessId=${businessId}`, { token: businessToken });
  const row = Array.isArray(agenda.data) ? agenda.data.find((item) => item.id === appointmentId) : null;
  check("el negocio ve la cita con los datos del cliente", !!row && row.customer?.email === DEMO.clientEmail, JSON.stringify(row));

  const confirmed = await call(`/appointments/${appointmentId}/status`, {
    method: "PATCH",
    token: businessToken,
    body: { status: "CONFIRMED" },
  });
  check("el negocio confirma la cita", confirmed.data?.status === "CONFIRMED", JSON.stringify(confirmed.data));

  const completed = await call(`/appointments/${appointmentId}/status`, {
    method: "PATCH",
    token: businessToken,
    body: { status: "COMPLETED" },
  });
  check("el negocio marca la cita como completada", completed.data?.status === "COMPLETED", JSON.stringify(completed.data));

  const clientCannotConfirm = await call(`/appointments/${appointmentId}/status`, {
    method: "PATCH",
    token: clientToken,
    body: { status: "CONFIRMED" },
  });
  check("el cliente no puede confirmar su propia cita", clientCannotConfirm.status === 403, `status=${clientCannotConfirm.status}`);

  // Eliminar una cuenta con citas
  const firstEnd = new Date(booked.data?.endAt ?? 0).getTime();
  const freeSlots = slots.filter((candidate) => new Date(candidate.startAt).getTime() >= firstEnd);
  check("quedan horarios libres después de la primera cita", freeSlots.length > 0);

  const tempEmail = `temporal.${Date.now()}@melon.test`;
  const tempSession = await ensureAccount("client", tempEmail, "Temporal");
  const tempToken = tempSession?.token;
  if (tempToken) {
    const tempBooking = await call("/appointments", {
      method: "POST",
      token: tempToken,
      body: { businessId, serviceId: service.id, startAt: (freeSlots[0] ?? slot).startAt },
    });
    check("cuenta temporal reserva una cita", tempBooking.status === 201, JSON.stringify(tempBooking.data));

    const removed = await call("/users/me", {
      method: "DELETE",
      token: tempToken,
      body: { password: DEMO.password, reason: "bugs", comment: "Prueba de humo" },
    });
    check("borrar una cuenta con citas funciona", removed.status === 200 && removed.data?.ok === true, JSON.stringify(removed.data));

    const after = await call(`/appointments?businessId=${businessId}`, { token: businessToken });
    const stillThere = Array.isArray(after.data) && after.data.some((item) => item.id === tempBooking.data?.id);
    check("sus citas desaparecen de la agenda del negocio", !stillThere);
  }

  // Deja una reserva pendiente para verla en la app.
  const demoSlot = freeSlots[freeSlots.length - 1];
  if (demoSlot) {
    const pending = await call("/appointments", {
      method: "POST",
      token: clientToken,
      body: { businessId, serviceId: service.id, startAt: demoSlot.startAt, customerNote: "Cita de demostración" },
    });
    check("queda una cita pendiente de demostración", pending.status === 201, JSON.stringify(pending.data));
    if (pending.data?.startAt) {
      console.log(`\nCita pendiente de demo: ${pending.data.startAt}`);
    }
  }

  console.log(`\n${results.length - failures}/${results.length} comprobaciones OK`);
  console.log(`\nCuenta de negocio: ${DEMO.businessEmail} / ${DEMO.password}`);
  console.log(`Cuenta de cliente: ${DEMO.clientEmail} / ${DEMO.password}\n`);

  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error("Error inesperado:", error);
  process.exit(1);
});
