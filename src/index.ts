/**
 * Panamanian national ID (cédula): ONE canonical normalization, breakdown by kind, structural validation, masking,
 * and redaction of cédulas inside free text.
 *
 * Structure: province code + tomo + folio (e.g. 8-123-4567); PE, N and E for those born abroad, naturalized and
 * foreign residents; AV / PI suffixes on the province code. No official check-digit algorithm is published, so none
 * is invented here: `dv.status` defaults to `no_configurado` and is injected by the caller.
 *
 * Hard rules: never compare raw cédulas (always `normalize`); no function throws; no message echoes its input;
 * the module is pure (no salts, no crypto, no I/O).
 */

export type CedulaKind = "nacimiento" | "pe" | "n" | "e" | "desconocido";
export type CedulaLetters = "AV" | "PI";
/** `no_configurado` (default, no official algorithm) or `no_aplica` (the number carries no check digit). */
export type DvStatus = "no_configurado" | "no_aplica";

export type CedulaErrorCode =
  | "vacia"
  | "formato_invalido"
  | "bloque_vacio"
  | "provincia_invalida"
  | "prefijo_desconocido"
  | "caracter_invalido"
  | "bloque_muy_largo"
  | "tomo_fuera_de_rango"
  | "folio_fuera_de_rango";

/** Non-blocking notices. */
export type CedulaWarning =
  | "ceros_a_la_izquierda_eliminados"
  | "letras_no_verificadas_oficialmente"
  | "pe_descontinuada_desde_2002"
  | "e_provincia_fuera_de_rango"
  | "dv_no_verificado";

export interface ParsedCedula {
  /** Canonical form: the only thing to encrypt, hash or compare. */
  canonical: string;
  kind: Exclude<CedulaKind, "desconocido">;
  /** First block as in the canonical form: "8", "13", "PE", "N", "E", "1AV", "12PI". */
  prefix: string;
  /** Province 1..13 (birth, AV/PI) or the province of an E request. Null for PE and N. */
  province: number | null;
  letters: CedulaLetters | null;
  /** Second block: tomo (birth/PE/N) or province (E). */
  block2: number;
  /** Third block: folio (birth/PE/N) or sequence number (E). */
  block3: number;
  warnings: CedulaWarning[];
}

export interface ParseError {
  ok: false;
  code: CedulaErrorCode;
  /** Panamanian Spanish, ready for the UI. Never includes the input. */
  message: string;
  /** `desconocido` when the shape has three blocks but the prefix is not recognized. */
  kind?: "desconocido";
}

export interface ValidateOk {
  ok: true;
  canonical: string;
  kind: Exclude<CedulaKind, "desconocido">;
  letters: CedulaLetters | null;
  /** `8-XXX-4567`: the only form that should leave the process. */
  masked: string;
  warnings: CedulaWarning[];
  dv: { status: DvStatus };
}

export type ValidateResult = ValidateOk | (ParseError & { canonical: null; masked: null; warnings: []; dv: { status: DvStatus } });

export interface ValidateOptions {
  dvStatus?: DvStatus;
}

export const PROVINCE_MIN = 1;
export const PROVINCE_MAX = 13;
export const TOMO_MAX_DIGITS = 4;
export const FOLIO_MAX_DIGITS = 6;

/** Canonical form. The province block of `E` is relaxed (out of range is a warning, not an error). */
export const CANONICAL_PATTERN: RegExp = /^(?:(?:[1-9]|1[0-3])(?:AV|PI)?|PE|N|E)-[1-9][0-9]{0,3}-[1-9][0-9]{0,5}$/;
/** Masked form. */
export const MASKED_PATTERN: RegExp = /^[0-9A-Z]{1,4}-X{2,4}-[0-9]{1,6}$/;

export const MESSAGES = {
  vacia: "Ingrese el número de cédula.",
  sin_guiones: "La cédula debe llevar guiones, por ejemplo 8-123-4567.",
  tres_bloques: "La cédula debe tener exactamente tres bloques.",
  bloque_vacio: "La cédula tiene un bloque vacío.",
  provincia_invalida: `El código de provincia debe estar entre ${PROVINCE_MIN} y ${PROVINCE_MAX}.`,
  prefijo_desconocido: "El prefijo de la cédula no es un tipo reconocido.",
  caracter_invalido: "La cédula solo admite números en los bloques segundo y tercero.",
  tomo_muy_largo: `El segundo bloque no puede exceder ${TOMO_MAX_DIGITS} dígitos.`,
  folio_muy_largo: `El tercer bloque no puede exceder ${FOLIO_MAX_DIGITS} dígitos.`,
  tomo_fuera_de_rango: "El tomo de la cédula debe ser mayor que cero.",
  folio_fuera_de_rango: "El folio de la cédula debe ser mayor que cero.",
} as const;

/** Typographic dashes mapped to "-". */
const DASHES = /[‐‑‒–—―−﹣－]/g;
const DIGITS = /^[0-9]+$/;

/** NFKC, dashes, no whitespace, uppercase. Null when empty or not a string. Never throws. */
function clean(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.normalize("NFKC").replace(DASHES, "-").replace(/\s+/g, "").toUpperCase();
  return text === "" ? null : text;
}

function stripZeros(block: string): { value: string; stripped: boolean } {
  if (!DIGITS.test(block) || block.length < 2) return { value: block, stripped: false };
  const value = block.replace(/^0+(?=[0-9])/, "");
  return { value, stripped: value !== block };
}

interface Blocks {
  prefix: string;
  block2: string;
  block3: string;
  zerosStripped: boolean;
}

function split(text: string): { ok: true; blocks: Blocks } | { ok: false; error: ParseError } {
  const fail = (code: CedulaErrorCode, message: string) => ({ ok: false as const, error: { ok: false as const, code, message } });
  if (!text.includes("-")) return fail("formato_invalido", MESSAGES.sin_guiones);
  const parts = text.split("-");
  if (parts.length !== 3) return fail("formato_invalido", MESSAGES.tres_bloques);
  const [p0, p1, p2] = parts as [string, string, string];
  if (p0 === "" || p1 === "" || p2 === "") return fail("bloque_vacio", MESSAGES.bloque_vacio);
  // Leading zeros of the province number, also before AV/PI (01AV -> 1AV).
  const pm = /^([0-9]+)([A-Z]*)$/.exec(p0);
  let prefix = p0;
  let zerosStripped = false;
  if (pm) {
    const z = stripZeros(pm[1] as string);
    prefix = `${z.value}${pm[2] ?? ""}`;
    zerosStripped = z.stripped;
  }
  const b2 = stripZeros(p1);
  const b3 = stripZeros(p2);
  return { ok: true, blocks: { prefix, block2: b2.value, block3: b3.value, zerosStripped: zerosStripped || b2.stripped || b3.stripped } };
}

/** Canonical form, or null when the input has no three normalizable blocks. Never throws. */
export function normalize(input: string | null | undefined): string | null {
  const text = clean(input);
  if (text === null) return null;
  const s = split(text);
  return s.ok ? `${s.blocks.prefix}-${s.blocks.block2}-${s.blocks.block3}` : null;
}

/** Accepts ONLY a canonical form; anything else returns "XXX" (never leaks). The middle block is always 3 X. */
export function mask(canonical: string): string {
  if (typeof canonical !== "string" || !CANONICAL_PATTERN.test(canonical)) return "XXX";
  const parts = canonical.split("-");
  return `${parts[0]}-XXX-${parts[2]}`;
}

function err(code: CedulaErrorCode, message: string, kind?: "desconocido"): ParseError {
  return kind ? { ok: false, code, message, kind } : { ok: false, code, message };
}

/** Detects the kind, checks ranges and explains a rejection with a stable code. Never throws. */
export function parse(input: string | null | undefined): ParsedCedula | ParseError {
  const text = clean(input);
  if (text === null) return err("vacia", MESSAGES.vacia);
  const s = split(text);
  if (!s.ok) return s.error;
  const { prefix, block2, block3, zerosStripped } = s.blocks;

  if (!DIGITS.test(block2) || !DIGITS.test(block3)) return err("caracter_invalido", MESSAGES.caracter_invalido);
  if (block2.length > TOMO_MAX_DIGITS) return err("bloque_muy_largo", MESSAGES.tomo_muy_largo);
  if (block3.length > FOLIO_MAX_DIGITS) return err("bloque_muy_largo", MESSAGES.folio_muy_largo);
  const b2 = Number(block2);
  const b3 = Number(block3);
  if (b2 === 0) return err("tomo_fuera_de_rango", MESSAGES.tomo_fuera_de_rango);
  if (b3 === 0) return err("folio_fuera_de_rango", MESSAGES.folio_fuera_de_rango);

  const warnings: CedulaWarning[] = [];
  if (zerosStripped) warnings.push("ceros_a_la_izquierda_eliminados");
  const canonical = `${prefix}-${block2}-${block3}`;

  const birth = /^([0-9]+)([A-Z]*)$/.exec(prefix);
  if (birth) {
    const province = Number(birth[1]);
    const letters = birth[2] ?? "";
    if (letters !== "" && letters !== "AV" && letters !== "PI") return err("prefijo_desconocido", MESSAGES.prefijo_desconocido, "desconocido");
    if (province < PROVINCE_MIN || province > PROVINCE_MAX) return err("provincia_invalida", MESSAGES.provincia_invalida);
    if (letters !== "") warnings.push("letras_no_verificadas_oficialmente");
    return { canonical, kind: "nacimiento", prefix, province, letters: letters === "" ? null : (letters as CedulaLetters), block2: b2, block3: b3, warnings };
  }
  if (prefix === "PE") {
    warnings.push("pe_descontinuada_desde_2002");
    return { canonical, kind: "pe", prefix, province: null, letters: null, block2: b2, block3: b3, warnings };
  }
  if (prefix === "N") return { canonical, kind: "n", prefix, province: null, letters: null, block2: b2, block3: b3, warnings };
  if (prefix === "E") {
    if (b2 < PROVINCE_MIN || b2 > PROVINCE_MAX) warnings.push("e_provincia_fuera_de_rango");
    return { canonical, kind: "e", prefix, province: b2, letters: null, block2: b2, block3: b3, warnings };
  }
  return err("prefijo_desconocido", MESSAGES.prefijo_desconocido, "desconocido");
}

/** parse + mask + check-digit status. What forms and APIs should call. Never throws. */
export function validate(input: string | null | undefined, options?: ValidateOptions): ValidateResult {
  const dv = { status: options?.dvStatus === "no_aplica" ? ("no_aplica" as const) : ("no_configurado" as const) };
  const p = parse(input);
  if ("ok" in p) return { ...p, canonical: null, masked: null, warnings: [], dv };
  const warnings: CedulaWarning[] = dv.status === "no_aplica" ? [...p.warnings] : [...p.warnings, "dv_no_verificado"];
  return { ok: true, canonical: p.canonical, kind: p.kind, letters: p.letters, masked: mask(p.canonical), warnings, dv };
}

/**
 * Masks every valid cédula found in free text (notes, reasons, comments) before it is logged or stored.
 * Tolerates spaces, typographic dashes and leading zeros. Text that only looks like a cédula but does not validate
 * is left alone. The returned text is NFKC-normalized and has invisible format characters (zero-width spaces...)
 * removed, so a cédula cannot hide behind them.
 */
export function redactText(text: string): string {
  if (typeof text !== "string" || text === "") return "";
  const nfkc = text.normalize("NFKC").replace(/\p{Cf}/gu, "");
  const SEP = "[\\s‐‑‒–—―−﹣－-]{1,3}";
  const re = new RegExp(`(?<![0-9A-Za-z])((?:0*[0-9]{1,2}(?:AV|PI)?|PE|N|E))${SEP}(0*[0-9]{1,4})${SEP}(0*[0-9]{1,6})(?![0-9])`, "giu");
  return nfkc.replace(re, (whole, a: string, b: string, c: string) => {
    const r = validate(`${a}-${b}-${c}`);
    return r.ok ? r.masked : whole;
  });
}
