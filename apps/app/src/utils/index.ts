import { Alert, Platform } from "react-native";
import Constants from "expo-constants";
import { getLocales } from "expo-localization";
import { DateTime } from "luxon";
import { Importance } from "../types";

export { initialsFromName } from "../styles/theme";

export const CURRENCY_OPTIONS: { code: string; label: string }[] = [
  { code: "JPY", label: "Yen japonés (JPY)" }, { code: "USD", label: "Dólar estadounidense (USD)" },
  { code: "CRC", label: "Colón costarricense (CRC)" }, { code: "MXN", label: "Peso mexicano (MXN)" },
  { code: "GTQ", label: "Quetzal (GTQ)" }, { code: "HNL", label: "Lempira (HNL)" },
  { code: "NIO", label: "Córdoba (NIO)" }, { code: "PAB", label: "Balboa (PAB)" },
  { code: "COP", label: "Peso colombiano (COP)" }, { code: "PEN", label: "Sol peruano (PEN)" },
  { code: "CLP", label: "Peso chileno (CLP)" }, { code: "ARS", label: "Peso argentino (ARS)" },
  { code: "BOB", label: "Boliviano (BOB)" }, { code: "BRL", label: "Real brasileño (BRL)" },
  { code: "DOP", label: "Peso dominicano (DOP)" }, { code: "UYU", label: "Peso uruguayo (UYU)" },
  { code: "EUR", label: "Euro (EUR)" }, { code: "GBP", label: "Libra esterlina (GBP)" },
  { code: "CHF", label: "Franco suizo (CHF)" }, { code: "CAD", label: "Dólar canadiense (CAD)" },
  { code: "AUD", label: "Dólar australiano (AUD)" }, { code: "KRW", label: "Won surcoreano (KRW)" },
  { code: "CNY", label: "Yuan chino (CNY)" }, { code: "HKD", label: "Dólar de Hong Kong (HKD)" },
  { code: "TWD", label: "Nuevo dólar taiwanés (TWD)" }, { code: "SGD", label: "Dólar de Singapur (SGD)" },
  { code: "THB", label: "Baht tailandés (THB)" }, { code: "VND", label: "Dong vietnamita (VND)" },
  { code: "PHP", label: "Peso filipino (PHP)" }, { code: "IDR", label: "Rupia indonesia (IDR)" },
  { code: "MYR", label: "Ringgit malasio (MYR)" }, { code: "INR", label: "Rupia india (INR)" },
  { code: "AED", label: "Dírham (AED)" }, { code: "SAR", label: "Riyal saudí (SAR)" },
];

export const deviceCurrency = () => {
  try {
    const code = getLocales()[0]?.currencyCode?.toUpperCase();
    if (code && /^[A-Z]{3}$/.test(code)) return code;
  } catch { /* Use default. */ }
  return "JPY";
};

export const formatMoney = (amount: number, currency = "JPY") => {
  const code = (currency || "JPY").toUpperCase();
  try {
    const parts = new Intl.NumberFormat("es", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(amount);
    const symbol = parts.find((part) => part.type === "currency")?.value ?? code;
    const raw = parts.filter((part) => part.type !== "currency").map((part) => part.value).join("").trim();
    const [integer, decimal] = raw.split(",");
    return `${symbol}${integer.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${decimal === undefined ? "" : `,${decimal}`}`;
  } catch { return `${code} ${amount.toLocaleString("es")}`; }
};

export const currencyLabel = (code: string) => CURRENCY_OPTIONS.find((option) => option.code === code)?.label ?? code;
const hasDom = typeof window !== "undefined" && typeof window.alert === "function";
export type ToastVariant = "success" | "error" | "info";
export type ToastInput = { title: string; message?: string; variant?: ToastVariant };
export type ConfirmInput = { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void };
let toastListener: ((toast: ToastInput) => void) | null = null;
let confirmListener: ((request: ConfirmInput) => void) | null = null;

export const setOverlayListeners = (
  toasts: ((toast: ToastInput) => void) | null,
  confirms: ((request: ConfirmInput) => void) | null,
) => { toastListener = toasts; confirmListener = confirms; };

export const notify = (title: string, message?: string, variant: ToastVariant = "info") => {
  if (toastListener) return toastListener({ title, message, variant });
  if (Platform.OS === "web" && hasDom) return window.alert([title, message].filter(Boolean).join("\n\n"));
  Alert.alert(title, message);
};

export const confirmAction = (title: string, message: string, confirmLabel: string, onConfirm: () => void, destructive = false) => {
  if (confirmListener) return confirmListener({ title, message, confirmLabel, destructive, onConfirm });
  if (Platform.OS === "web" && hasDom && typeof window.confirm === "function") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancelar", style: "cancel" },
    { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: onConfirm },
  ]);
};

export const WEEKDAY_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const isValidTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const buildMonthGrid = (month: DateTime) => {
  const monday = month.startOf("month").minus({ days: month.startOf("month").weekday - 1 });
  return Array.from({ length: 42 }, (_, index) => monday.plus({ days: index }));
};
export const nextDays = (count: number, from: DateTime = DateTime.now()) =>
  Array.from({ length: count }, (_, index) => from.startOf("day").plus({ days: index }));

export const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");
const isProduction = typeof __DEV__ === "boolean" ? !__DEV__ : process.env.NODE_ENV === "production";
const publicUrl = (value: string, variable: string) => {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error(`${variable} debe ser una URL válida`); }
  if (!["http:", "https:"].includes(parsed.protocol) || (isProduction && parsed.protocol !== "https:")) {
    throw new Error(`${variable} debe usar HTTPS en producción`);
  }
  return trimTrailingSlash(value);
};

export const LEGAL_BASE_URL = publicUrl(
  (process.env.EXPO_PUBLIC_LEGAL_BASE_URL as string | undefined)?.trim() ||
    (isProduction ? "" : "http://localhost:3000"),
  "EXPO_PUBLIC_LEGAL_BASE_URL",
);

export const dayLabel = (date: DateTime, withYear = false) => {
  const formatted = date.setLocale("es").toFormat(withYear ? "ccc d LLL yyyy" : "ccc d LLL");
  return formatted ? formatted[0].toUpperCase() + formatted.slice(1) : date.toISODate() ?? "";
};
export const normalizeLocationText = (value?: string | null) =>
  (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const getCountryDisplayName = (countryCode?: string | null) => {
  if (!countryCode) return "";
  try { return new Intl.DisplayNames(["es"], { type: "region" }).of(countryCode.toUpperCase()) || countryCode; }
  catch { return countryCode; }
};
export const splitPhoneParts = (value: string, phoneCodes: string[]) => {
  const trimmed = value.trim();
  const code = phoneCodes.find((item) => trimmed.startsWith(item)) || "";
  return { code, number: code ? trimmed.slice(code.length).trim() : trimmed };
};
export const resolveTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
};
const getExpoHost = () => {
  const candidates = [
    (Constants as { expoConfig?: { hostUri?: string } }).expoConfig?.hostUri,
    (Constants as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } }).manifest2?.extra?.expoClient?.hostUri,
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost,
  ];
  for (const candidate of candidates) {
    const host = candidate?.split(",")[0]?.split(":")[0]?.trim();
    if (host) return host;
  }
  return null;
};
export const resolveApiBaseUrl = () => {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL as string | undefined)?.trim();
  if (configured) return publicUrl(configured, "EXPO_PUBLIC_API_BASE_URL");
  if (isProduction) throw new Error("EXPO_PUBLIC_API_BASE_URL es obligatoria en producción");
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.hostname) {
    return `http://${window.location.hostname}:3000`;
  }
  const expoHost = getExpoHost();
  if (expoHost) return `http://${expoHost}:3000`;
  return Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
};

export const isoToday = () => new Date().toISOString().slice(0, 10);
export const expandDateRange = (startIso: string, endIso: string) => {
  const start = DateTime.fromISO(startIso).startOf("day");
  const end = DateTime.fromISO(endIso).startOf("day");
  if (!start.isValid || !end.isValid) return [];
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  const dates: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    const iso = cursor.toISODate();
    if (iso) dates.push(iso);
    cursor = cursor.plus({ days: 1 });
  }
  return dates;
};
export const formatTime = (iso: string, zone: string) => {
  const date = DateTime.fromISO(iso, { zone });
  return date.isValid ? date.toFormat("HH:mm") : "Hora";
};
export const formatDateTime = (iso: string, zone: string) => {
  const date = DateTime.fromISO(iso, { zone });
  return date.isValid ? date.toFormat("dd LLL · HH:mm") : "Fecha";
};
export const getErrorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;
export const nullIfBlank = (value: string) => value.trim().length ? value : null;
export const cleanOptionalText = (value: unknown) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return !trimmed || trimmed.toLowerCase() === "null" ? "" : value;
};
export const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "===".slice((base64.length + 3) % 4);
    if (typeof atob !== "function") return null;
    const value = JSON.parse(atob(padded));
    return value && typeof value === "object" ? value as Record<string, unknown> : null;
  } catch { return null; }
};
export const passwordStrength = (password: string) => {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (password.length >= 10) score += 1;
  return score;
};
export const importanceColorMap: Record<Importance, string> = { low: "#10b981", medium: "#2563eb", high: "#f97316" };
export const importanceLabelMap: Record<Importance, string> = { low: "Baja", medium: "Media", high: "Alta" };
export const COUNTRY_OPTIONS = [
  "Afganistán","Albania","Alemania","Andorra","Angola","Arabia Saudita","Argelia","Argentina","Armenia","Australia","Austria","Azerbaiyán","Bahamas","Bangladés","Barbados","Baréin","Bélgica","Belice","Benín","Bielorrusia","Birmania","Bolivia","Bosnia y Herzegovina","Botsuana","Brasil","Brunéi","Bulgaria","Burkina Faso","Burundi","Bután","Cabo Verde","Camboya","Camerún","Canadá","Catar","Chad","Chile","China","Chipre","Colombia","Comoras","Corea del Norte","Corea del Sur","Costa Rica","Croacia","Cuba","Dinamarca","Dominica","Ecuador","Egipto","El Salvador","Emiratos Árabes Unidos","Eritrea","Eslovaquia","Eslovenia","España","Estados Unidos","Estonia","Esuatini","Etiopía","Filipinas","Finlandia","Fiyi","Francia","Gabón","Gambia","Georgia","Ghana","Granada","Grecia","Guatemala","Guinea","Guinea-Bisáu","Guinea Ecuatorial","Guyana","Haití","Honduras","Hungría","India","Indonesia","Irak","Irán","Irlanda","Islandia","Islas Marshall","Islas Salomón","Israel","Italia","Jamaica","Japón","Jordania","Kazajistán","Kenia","Kirguistán","Kiribati","Kuwait","Laos","Lesoto","Letonia","Líbano","Liberia","Libia","Liechtenstein","Lituania","Luxemburgo","Madagascar","Malasia","Malaui","Maldivas","Malí","Malta","Marruecos","Mauricio","Micronesia","Moldavia","Mónaco","Mongolia","Montenegro","Mozambique","Namibia","Nauru","Nepal","Nicaragua","Níger","Nigeria","Noruega","Nueva Zelanda","Omán","Países Bajos","Pakistán","Palaos","Panamá","Papúa Nueva Guinea","Paraguay","Perú","Polonia","Portugal","Reino Unido","República Centroafricana","República Checa","República del Congo","República Democrática del Congo","República Dominicana","Ruanda","Rumania","Rusia","Samoa","San Cristóbal y Nieves","San Marino","San Vicente y las Granadinas","Santa Lucía","Santo Tomé y Príncipe","Senegal","Serbia","Seychelles","Sierra Leona","Singapur","Siria","Somalia","Sri Lanka","Sudáfrica","Sudán","Sudán del Sur","Suecia","Suiza","Surinam","Tailandia","Tanzania","Tayikistán","Timor Oriental","Togo","Tonga","Trinidad y Tobago","Túnez","Turkmenistán","Turquía","Tuvalu","Ucrania","Uganda","Uruguay","Uzbekistán","Vanuatu","Vaticano","Venezuela","Vietnam","Yemen","Yibuti","Zambia","Zimbabue",
];
export const defaultTimezones = ["UTC","Asia/Tokyo","Asia/Seoul","Asia/Singapore","Asia/Shanghai","Asia/Hong_Kong","Asia/Dubai","Asia/Bangkok","Asia/Kolkata","Asia/Jakarta"];
export const asiaCountries = ["Japan","Korea, Republic of","Singapore","China","Hong Kong","Taiwan","United Arab Emirates","Saudi Arabia","Thailand","Viet Nam","Philippines","Indonesia","India"];
export const phoneCodes = ["+81","+82","+65","+86","+852","+886","+971","+966","+66","+84","+63","+62","+91"];
export const serviceTemplates: { name: string; durationMin: number; priceYen: number }[] = [
  { name: "Consulta inicial", durationMin: 30, priceYen: 0 },
  { name: "Servicio estandar", durationMin: 60, priceYen: 5000 },
  { name: "Servicio premium", durationMin: 90, priceYen: 8000 },
  { name: "Seguimiento", durationMin: 45, priceYen: 3000 },
];
