import { resolveApiBaseUrl, trimTrailingSlash } from "../utils";

export const API_BASE_URL = resolveApiBaseUrl();

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  token?: string | null;
  body?: unknown;
};

export type UserKind = "client" | "business";
export type AppointmentStatus = "BOOKED" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

export type Me = {
  id: string;
  email: string;
  kind: UserKind;
  name?: string | null;
  phone?: string | null;
  role?: string | null;
  avatarUrl?: string | null;
  notifyApp?: boolean;
  notifyEmail?: boolean;
  notifySms?: boolean;
  visibility?: boolean;
};

export type NotificationRecord = {
  id: string;
  kind: UserKind;
  type: string;
  title: string;
  body: string;
  relatedId?: string | null;
  readAt?: string | null;
  createdAt: string;
};

export type Service = {
  id: string;
  businessId: string;
  name: string;
  durationMin: number;
  price: number;
  isActive: boolean;
};

export type BusinessRecord = {
  id: string;
  name: string;
  category: string;
  timezone: string;
  currency: string;
  phone?: string | null;
  address?: string | null;
  country?: string | null;
  region?: string | null;
  logoUrl?: string | null;
  status?: string;
  owner?: { id: string; name?: string | null; avatarUrl?: string | null };
  services?: Service[];
};

export type Slot = { startAt: string; endAt: string };

export type AvailabilityResponse = {
  date: string;
  timezone: string;
  serviceDurationMin: number;
  stepMinutes: number;
  slots: Slot[];
};

export type AppointmentCustomer = {
  id: string;
  name?: string | null;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
};

export type AppointmentRecord = {
  id: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  customerNote?: string | null;
  customer: AppointmentCustomer;
  service: { id: string; name: string; durationMin: number; price: number };
  business: {
    id: string;
    name: string;
    category: string;
    timezone: string;
    currency: string;
    logoUrl?: string | null;
    phone?: string | null;
    address?: string | null;
  };
};

export type AvailabilityRule = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type AvailabilityException = {
  id: string;
  date: string;
  isClosed: boolean;
  startTime?: string | null;
  endTime?: string | null;
};

export type RuleInput = { dayOfWeek: number; startTime: string; endTime: string };

function messageFromBody(data: unknown, fallback: string): string {
  if (typeof data === "string" && data.trim()) return data;
  if (Array.isArray(data)) {
    const parts = data
      .map((item) => (typeof item === "string" ? item : (item as { message?: string })?.message))
      .filter(Boolean);
    if (parts.length) return parts.join(". ");
  }
  if (data && typeof data === "object") {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
    if (Array.isArray(message)) {
      const parts = message.filter((m): m is string => typeof m === "string");
      if (parts.length) return parts.join(". ");
    }
  }
  return fallback;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", token, body } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${trimTrailingSlash(API_BASE_URL)}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch {
      parsed = undefined;
    }
    throw new Error(messageFromBody(parsed, `Error ${res.status}`));
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const query = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === "") return;
    search.set(key, String(value));
  });
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

export const api = {
  auth: {
    login: (email: string, password: string, kind?: UserKind) =>
      request<{ token: string; refreshToken: string; user: Me }>("/auth/login", {
        method: "POST",
        body: { email, password, kind },
      }),
    refresh: (refreshToken: string) =>
      request<{ token: string; refreshToken: string }>("/auth/refresh", {
        method: "POST",
        body: { refreshToken },
      }),
    forgotPassword: (email: string) =>
      request<{ ok: boolean; message: string }>("/auth/forgot-password", {
        method: "POST",
        body: { email },
      }),
    oauthExchange: (payload: {
      accessToken?: string;
      idToken?: string;
      provider?: string;
      kind?: string;
      email?: string;
      name?: string;
      acceptedTerms?: boolean;
    }) =>
      request<{ token: string; refreshToken: string; user: Me }>("/auth/oauth/exchange", {
        method: "POST",
        body: payload,
      }),
    oauthCode: (payload: {
      provider: string;
      code: string;
      redirectUri: string;
      codeVerifier?: string;
      kind?: string;
      acceptedTerms?: boolean;
    }) =>
      request<{ token: string; refreshToken: string; user: Me }>("/auth/oauth/code", {
        method: "POST",
        body: payload,
      }),
  },
  users: {
    me: (token: string) => request<Me>("/users/me", { token }),
    updateMe: (token: string, data: Record<string, unknown>) =>
      request<Me>("/users/me", { method: "PATCH", token, body: data }),
    deleteMe: (token: string, password: string, reason: string, comment?: string) =>
      request<{ ok: boolean }>("/users/me", {
        method: "DELETE",
        token,
        body: { password, reason, comment },
      }),
    registerClient: (data: {
      name: string;
      email: string;
      password: string;
      acceptedTerms: boolean;
    }) => request("/users/client", { method: "POST", body: data }),
    registerBusiness: (data: {
      name: string;
      email: string;
      password: string;
      role?: string;
      acceptedTerms: boolean;
    }) => request("/users/business", { method: "POST", body: data }),
    activities: (token: string) => request<unknown[]>("/users/activities", { token }),
    createActivity: (token: string, data: Record<string, unknown>) =>
      request("/users/activities", { method: "POST", token, body: data }),
    updateActivity: (token: string, id: string, data: Record<string, unknown>) =>
      request(`/users/activities/${id}`, { method: "PATCH", token, body: data }),
  },
  businesses: {
    list: () => request<BusinessRecord[]>("/businesses"),
    mine: (token: string) => request<BusinessRecord[]>("/businesses/mine", { token }),
    create: (token: string, data: Record<string, unknown>) =>
      request<BusinessRecord>("/businesses", { method: "POST", token, body: data }),
    update: (token: string, businessId: string, data: Record<string, unknown>) =>
      request<BusinessRecord>(`/businesses/${businessId}`, { method: "PATCH", token, body: data }),
    services: (businessId: string, all = false) =>
      request<Service[]>(`/businesses/${businessId}/services${query({ all: all ? 1 : undefined })}`),
    createService: (token: string, businessId: string, data: Record<string, unknown>) =>
      request<Service>(`/businesses/${businessId}/services`, { method: "POST", token, body: data }),
    updateService: (token: string, businessId: string, serviceId: string, data: Record<string, unknown>) =>
      request<Service>(`/businesses/${businessId}/services/${serviceId}`, {
        method: "PATCH",
        token,
        body: data,
      }),
    rules: (businessId: string) => request<AvailabilityRule[]>(`/businesses/${businessId}/rules`),
    setRules: (token: string, businessId: string, rules: RuleInput[]) =>
      request<AvailabilityRule[]>(`/businesses/${businessId}/rules`, {
        method: "PUT",
        token,
        body: rules,
      }),
    exceptions: (businessId: string) =>
      request<AvailabilityException[]>(`/businesses/${businessId}/exceptions`),
    addException: (token: string, businessId: string, data: Record<string, unknown>) =>
      request<AvailabilityException>(`/businesses/${businessId}/exceptions`, {
        method: "POST",
        token,
        body: data,
      }),
    deleteException: (token: string, businessId: string, exceptionId: string) =>
      request<{ ok: boolean }>(`/businesses/${businessId}/exceptions/${exceptionId}`, {
        method: "DELETE",
        token,
      }),
    availability: (businessId: string, params: { date: string; serviceId: string; staffId?: string }) =>
      request<AvailabilityResponse>(`/businesses/${businessId}/availability${query(params)}`),
  },
  appointments: {
    list: (token: string, businessId?: string) =>
      request<AppointmentRecord[]>(`/appointments${query({ businessId, limit: 200 })}`, { token }),
    create: (token: string, data: Record<string, unknown>) =>
      request<AppointmentRecord>("/appointments", { method: "POST", token, body: data }),
    cancel: (token: string, id: string) =>
      request<AppointmentRecord>(`/appointments/${id}/cancel`, { method: "POST", token }),
    setStatus: (token: string, id: string, status: Exclude<AppointmentStatus, "BOOKED">) =>
      request<AppointmentRecord>(`/appointments/${id}/status`, {
        method: "PATCH",
        token,
        body: { status },
      }),
  },
  notifications: {
    list: (token: string) => request<NotificationRecord[]>("/notifications", { token }),
    unreadCount: (token: string) =>
      request<{ count: number }>("/notifications/unread-count", { token }),
    markRead: (token: string) =>
      request<{ updated: number }>("/notifications/read", { method: "POST", token }),
  },
};
