import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CANONICAL_PATTERN, MASKED_PATTERN, mask, normalize, parse, redactText, validate } from "../src/index.ts";
import { GARBAGE, INVALID, VALID } from "./cases.ts";

describe("normalize", () => {
  it("produces the canonical form for every valid case, idempotently", () => {
    for (const c of VALID) {
      const n = normalize(c.input);
      assert.equal(n, c.canonical, c.id);
      assert.match(n!, CANONICAL_PATTERN, c.id);
      assert.equal(normalize(n), n, c.id);
    }
  });
  it("returns null (never throws) without three blocks, and for non-strings", () => {
    for (const bad of ["", "   ", "8901234", "8-901-1234-5", "-901-1234", "8/901/1234"]) assert.equal(normalize(bad), null, bad);
    for (const g of GARBAGE) assert.doesNotThrow(() => normalize(g as string));
  });
  it("does not 'fix' O/0, I/1 or Cyrillic homoglyphs", () => {
    assert.notEqual(normalize("8-9O1-1234"), "8-901-1234");
    assert.notEqual(normalize("8-901-12З4"), "8-901-1234");
  });
});

describe("parse and validate", () => {
  it("detects kind, prefix, blocks, province, letters and warnings", () => {
    for (const c of VALID) {
      const p = parse(c.input);
      assert.ok(!("ok" in p), c.id);
      if ("ok" in p) continue;
      assert.deepEqual({ kind: p.kind, prefix: p.prefix, block2: p.block2, block3: p.block3, province: p.province, letters: p.letters }, { kind: c.kind, prefix: c.prefix, block2: c.block2, block3: c.block3, province: c.province, letters: c.letters }, c.id);
      assert.deepEqual([...p.warnings].sort(), [...c.warnings].sort(), c.id);
    }
  });
  it("covers the four kinds, both letter suffixes and all 13 provinces", () => {
    assert.deepEqual([...new Set(VALID.map((c) => c.kind))].sort(), ["e", "n", "nacimiento", "pe"]);
    for (let i = 1; i <= 13; i++) assert.equal(validate(`${i}-1-1`).ok, true, String(i));
  });
  it("validate: masked, canonical and dv status", () => {
    for (const c of VALID) {
      const r = validate(c.input);
      assert.equal(r.ok, true, c.id);
      assert.equal(r.canonical, c.canonical);
      assert.equal(r.masked, c.masked);
      assert.match(r.masked!, MASKED_PATTERN);
      assert.equal(r.dv.status, "no_configurado");
      assert.ok(r.warnings.includes("dv_no_verificado"));
      const na = validate(c.input, { dvStatus: "no_aplica" });
      assert.ok(!na.warnings.includes("dv_no_verificado"));
    }
  });
  it("rejects with the stable code and never echoes the input", () => {
    for (const c of INVALID) {
      const r = validate(c.input);
      assert.equal(r.ok, false, c.id);
      if (r.ok) continue;
      assert.equal(r.code, c.code, c.id);
      assert.equal(r.canonical, null);
      assert.equal(r.masked, null);
      assert.doesNotMatch(r.message, /901|1234|DROP/);
    }
    assert.equal(validate("8901234").ok === false && validate("8901234").message, "La cédula debe llevar guiones, por ejemplo 8-123-4567.");
  });
  it("garbage never throws and huge inputs are fast (no ReDoS)", () => {
    for (const g of GARBAGE) assert.equal(validate(g as string).ok, false);
    const t0 = performance.now();
    validate("8-" + "1".repeat(50_000) + "-" + "2".repeat(50_000));
    validate("-".repeat(100_000));
    redactText("8 - ".repeat(20_000));
    assert.ok(performance.now() - t0 < 500);
  });
  it("forged dvStatus does not mark a cédula as verified", () => {
    assert.equal(validate("8-901-1234", { dvStatus: "valido" as unknown as "no_aplica" }).dv.status, "no_configurado");
  });
});

describe("mask", () => {
  it("always 3 X in the middle, and 'XXX' for anything that is not canonical", () => {
    assert.equal(mask("8-901-1234"), "8-XXX-1234");
    assert.equal(mask("12PI-91-456"), "12PI-XXX-456");
    assert.equal(mask("8-1-1"), "8-XXX-1");
    for (const bad of ["", "8901234", "08-901-1234", "8-XXX-1234", null, undefined]) assert.equal(mask(bad as string), "XXX");
  });
});

describe("redactText", () => {
  it("masks valid cédulas inside free text, whatever the separators", () => {
    assert.equal(redactText("Llamó la Sra. con cédula 8-901-1234 ayer"), "Llamó la Sra. con cédula 8-XXX-1234 ayer");
    assert.equal(redactText("ced: 8 – 901 – 1234; otra PE-90-1234."), "ced: 8-XXX-1234; otra PE-XXX-1234.");
    assert.equal(redactText("e-8-9012 y 1av-90-123"), "E-XXX-9012 y 1AV-XXX-123");
    assert.equal(redactText("ced 8-901-0001234 y 08-0901-1234"), "ced 8-XXX-1234 y 8-XXX-1234");
    assert.equal(redactText("ced 8-\u200b901-1234"), "ced 8-XXX-1234");
  });
  it("leaves dates, phones and look-alikes that do not validate", () => {
    assert.equal(redactText("Fecha 2026-12-23, tel 6000-0001"), "Fecha 2026-12-23, tel 6000-0001");
    assert.equal(redactText("código 99-1-1"), "código 99-1-1");
    assert.equal(redactText(""), "");
  });
});
