/**
 * Specification as data. ALL cédulas are SYNTHETIC: any match with a real person is chance.
 */
import type { CedulaLetters, CedulaWarning } from "../src/index.ts";

export type Kind = "nacimiento" | "pe" | "n" | "e";
type W = Exclude<CedulaWarning, "dv_no_verificado">[];
export interface ValidCase { id: string; input: string; canonical: string; kind: Kind; letters: CedulaLetters | null; prefix: string; province: number | null; block2: number; block3: number; masked: string; warnings: W }
export interface InvalidCase { id: string; input: string; code: string; message?: string }

function v(id: string, input: string, canonical: string, kind: Kind, letters: CedulaLetters | null, warnings: W): ValidCase {
  const [prefix = "", b2 = "", b3 = ""] = canonical.split("-");
  const province = kind === "nacimiento" ? Number(prefix.replace(/[A-Z]+$/, "")) : kind === "e" ? Number(b2) : null;
  return { id, input, canonical, kind, letters, prefix, province, block2: Number(b2), block3: Number(b3), masked: `${prefix}-XXX-${b3}`, warnings };
}
const LET: W = ["letras_no_verificadas_oficialmente"];
const PE: W = ["pe_descontinuada_desde_2002"];
const Z: W = ["ceros_a_la_izquierda_eliminados"];

export const VALID: ValidCase[] = [
  v("V01", "1-905-77", "1-905-77", "nacimiento", null, []),
  v("V02", "2-701-1502", "2-701-1502", "nacimiento", null, []),
  v("V03", "3-88-4", "3-88-4", "nacimiento", null, []),
  v("V04", "4-900-1", "4-900-1", "nacimiento", null, []),
  v("V05", "5-12-345", "5-12-345", "nacimiento", null, []),
  v("V06", "6-711-2020", "6-711-2020", "nacimiento", null, []),
  v("V07", "7-822-1692", "7-822-1692", "nacimiento", null, []),
  v("V08", "8-901-1234", "8-901-1234", "nacimiento", null, []),
  v("V09", "9-123-456", "9-123-456", "nacimiento", null, []),
  v("V10", "10-15-999", "10-15-999", "nacimiento", null, []),
  v("V11", "11-7-12", "11-7-12", "nacimiento", null, []),
  v("V12", "12-450-3301", "12-450-3301", "nacimiento", null, []),
  v("V13", "13-902-456", "13-902-456", "nacimiento", null, []),
  v("V14", "8-1-1", "8-1-1", "nacimiento", null, []),
  v("V15", "8-9999-999999", "8-9999-999999", "nacimiento", null, []),
  v("V16", "  8 - 901 - 1234  ", "8-901-1234", "nacimiento", null, []),
  v("V17", "8–901–1234", "8-901-1234", "nacimiento", null, []),
  v("V18", "8—901—1234", "8-901-1234", "nacimiento", null, []),
  v("V19", "８-９０１-１２３４", "8-901-1234", "nacimiento", null, []),
  v("V20", "08-901-1234", "8-901-1234", "nacimiento", null, Z),
  v("V21", "8-0901-01234", "8-901-1234", "nacimiento", null, Z),
  v("V22", "8-901-1234\t", "8-901-1234", "nacimiento", null, []),
  v("V23", "8\u00a0-901-1234", "8-901-1234", "nacimiento", null, []),
  v("V24", "8−901−1234", "8-901-1234", "nacimiento", null, []),
  v("V25", "\n8-901-1234\r\n", "8-901-1234", "nacimiento", null, []),
  v("V26", "PE-90-1234", "PE-90-1234", "pe", null, PE),
  v("V27", "pe-90-1234", "PE-90-1234", "pe", null, PE),
  v("V28", "Pe-1-1", "PE-1-1", "pe", null, PE),
  v("V29", "ＰＥ-90-1234", "PE-90-1234", "pe", null, PE),
  v("V30", "N-19-9034", "N-19-9034", "n", null, []),
  v("V31", "n-21-475", "N-21-475", "n", null, []),
  v("V32", "N-017-371", "N-17-371", "n", null, Z),
  v("V33", "E-8-9012", "E-8-9012", "e", null, []),
  v("V34", "e-8-9012", "E-8-9012", "e", null, []),
  v("V35", "E-13-1", "E-13-1", "e", null, []),
  v("V36", "E-08-9012", "E-8-9012", "e", null, Z),
  v("V37", "E-14-500", "E-14-500", "e", null, ["e_provincia_fuera_de_rango"]),
  v("V38", "1AV-90-123", "1AV-90-123", "nacimiento", "AV", LET),
  v("V39", "1av-90-123", "1AV-90-123", "nacimiento", "AV", LET),
  v("V40", "13AV-12-345", "13AV-12-345", "nacimiento", "AV", LET),
  v("V41", "2PI-91-456", "2PI-91-456", "nacimiento", "PI", LET),
  v("V42", "12PI-91-456", "12PI-91-456", "nacimiento", "PI", LET),
  v("V43", "01AV-090-0123", "1AV-90-123", "nacimiento", "AV", [...Z, ...LET]),
];

export const INVALID: InvalidCase[] = [
  { id: "I01", input: "", code: "vacia" },
  { id: "I02", input: "   ", code: "vacia" },
  { id: "I03", input: "8901234", code: "formato_invalido" },
  { id: "I04", input: "8-901-1234-5", code: "formato_invalido" },
  { id: "I05", input: "8-901-", code: "bloque_vacio" },
  { id: "I06", input: "8--1234", code: "bloque_vacio" },
  { id: "I07", input: "0-901-1234", code: "provincia_invalida" },
  { id: "I08", input: "14-901-1234", code: "provincia_invalida" },
  { id: "I09", input: "14PI-90-123", code: "provincia_invalida" },
  { id: "I10", input: "X-901-1234", code: "prefijo_desconocido" },
  { id: "I11", input: "PI-90-123", code: "prefijo_desconocido" },
  { id: "I12", input: "EC-8-9012", code: "prefijo_desconocido" },
  { id: "I13", input: "8AB-90-123", code: "prefijo_desconocido" },
  { id: "I14", input: "8-9O1-1234", code: "caracter_invalido" },
  { id: "I15", input: "8-901-12I4", code: "caracter_invalido" },
  { id: "I16", input: "8-901-12З4", code: "caracter_invalido" },
  { id: "I17", input: "8-901-1234\u200b", code: "caracter_invalido" },
  { id: "I18", input: "8/901/1234", code: "formato_invalido" },
  { id: "I19", input: "8-901-1234567", code: "bloque_muy_largo" },
  { id: "I20", input: "8-12345-1234", code: "bloque_muy_largo" },
  { id: "I21", input: "8-000-1234", code: "tomo_fuera_de_rango" },
  { id: "I22", input: "8-901-0", code: "folio_fuera_de_rango" },
  { id: "I23", input: "8-901-1234'; DROP TABLE x;--", code: "formato_invalido" },
];

export const GARBAGE: unknown[] = [null, undefined, 0, 12345, {}, [], true, Symbol("x"), () => "x", "a".repeat(10_000), "-".repeat(10_000)];
