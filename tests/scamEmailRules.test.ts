import { describe, expect, it } from "bun:test";
import { applySeasonalRules, inspectEmailLinks, isGovernmentAddress, digitalWalletWarning, personalDetailsWarning, qrCodeWarning, seasonalWarnings, tollOrPostageWarning, verificationCodeWarning } from "../src/lib/scamEmailRules";

describe("QR-code request warnings", () => {
  for (const phrase of ["Scan this QR code to pay", "Use the QR code to verify", "QR code: confirm delivery details", "Escanee el código QR para pagar", "Código QR: verifique sus datos", "Confirme los datos de entrega con este código QR"]) {
    it(`warns in both languages: ${phrase}`, () => {
      expect(qrCodeWarning(phrase)).toBe(true);
      const result = applySeasonalRules({ score: 10, urgency: "low", flags: [], flags_es: [] }, phrase);
      expect(result.flags).toHaveLength(1);
      expect(result.flags_es).toHaveLength(1);
      expect(result.score).toBe(10);
    });
  }
  it("does not flag a QR code without a payment or verification request", () => {
    expect(qrCodeWarning("Here is the QR code you requested for the museum audio tour.")).toBe(false);
    expect(qrCodeWarning("Your delivery is on its way.")).toBe(false);
  });
});

describe("personal details are warning signs, not trust signs", () => {
  for (const phrase of ["we already have your information", "Your name is Alex. Your age: 72. Your address: 10 Example Street", "Ya tenemos su información", "Su nombre es Alex. Usted tiene 72 años. Su dirección: Calle Ejemplo"]) {
    it(`detects personal-detail claims: ${phrase}`, () => {
      expect(personalDetailsWarning(phrase)).toBe(true);
      const result = applySeasonalRules({ score: 80, urgency: "high", flags: [], flags_es: [] }, phrase);
      expect(result.score).toBe(80);
      expect(result.flags).toHaveLength(1);
      expect(result.flags_es).toHaveLength(1);
      expect(JSON.stringify(result.flags)).not.toContain("Alex");
      expect(JSON.stringify(result.flags_es)).not.toContain("Alex");
    });
  }
  it("does not flag unrelated delivery wording", () => {
    expect(personalDetailsWarning("Your order will arrive tomorrow.")).toBe(false);
  });
});

describe("seasonal enrollment warnings", () => {
  for (const phrase of ["open enrollment", "Medicare plan", "benefits card", "free rebate", "medical discount card"]) {
    it(`flags ${phrase} without automatically declaring high risk`, () => {
      const result = applySeasonalRules({ score: 10, urgency: "low", flags: [], flags_es: [] }, phrase);
      expect(result.flags.length).toBe(1);
      expect(result.flags_es.length).toBe(1);
      expect(result.score).toBe(10);
    });
  }
  for (const phrase of ["Provide your Medicare number", "Send your Social Security number", "Enter your bank information", "immediate sign-up"]) {
    it(`flags ${phrase}`, () => expect(seasonalWarnings(phrase).sensitiveRequest).toBe(true));
  }
});

describe("prize payment risk", () => {
  for (const fee of ["taxes", "shipping", "processing", "insurance", "release fee"]) {
    it(`enforces high risk for ${fee} even using a real charity name`, () => {
      const result = applySeasonalRules({ score: 15, urgency: "low", flags: [], flags_es: [] }, `The Red Cross says you won a prize. Pay the ${fee} to receive it.`);
      expect(result.score).toBe(75);
      expect(result.urgency).toBe("high");
      expect(result.flags.length).toBe(1);
      expect(result.flags_es.length).toBe(1);
    });
  }
  it("preserves a critical score", () => {
    expect(applySeasonalRules({ score: 95, urgency: "critical", flags: [], flags_es: [] }, "Pay shipping for your prize").urgency).toBe("critical");
  });
  it("applies the same high-risk floor in Spanish", () => {
    expect(applySeasonalRules({ score: 5, urgency: "low", flags: [], flags_es: [] }, "Pague los impuestos para recibir su premio").score).toBe(75);
  });
});

describe("real email destinations", () => {
  it("keeps the full hidden href even with a plain-text email alternative", () => {
    const { links } = inspectEmailLinks("Review your Medicare plan", '<a href="https://medicare.gov.example.com/enroll?source=email&amp;step=2">Medicare.gov</a>');
    expect(links).toEqual([{ address: "https://medicare.gov.example.com/enroll?source=email&step=2", government_warning: true }]);
  });
  it("shows every unique link, not just the displayed label", () => {
    expect(inspectEmailLinks("", '<a href="https://one.example/a">Click</a><a href="https://two.example/b">Click</a>').links.map(l => l.address)).toEqual(["https://one.example/a", "https://two.example/b"]);
  });
  it("does not confuse .gov inside a path or hostname with a .gov ending", () => {
    expect(isGovernmentAddress("https://example.com/irs.gov")).toBe(false);
    expect(isGovernmentAddress("https://irs.gov.example.com")).toBe(false);
    expect(isGovernmentAddress("https://www.medicare.gov/plan?x=1")).toBe(true);
  });
  it("does not warn that a true .gov hostname has a non-gov ending", () => {
    expect(inspectEmailLinks("Federal government: https://www.medicare.gov/plan").links[0]?.government_warning).toBe(false);
  });
  it("flags Spanish government claims", () => {
    expect(inspectEmailLinks("El gobierno le pide registrarse en https://example.com/seguro").links[0]?.government_warning).toBe(true);
  });
  it("excludes executable schemes and duplicate destinations", () => {
    expect(inspectEmailLinks("", '<a href="javascript:alert(1)">Government</a><a href="https://example.com/a">One</a><a href="https://example.com/a">Two</a>').links).toHaveLength(1);
  });
});
describe("high-risk code, wallet and toll or postage requests", () => {
  const base = { score: 10, urgency: "low" as const, flags: [], flags_es: [] };
  for (const phrase of [
    "Please reply with the verification code we just texted you.",
    "Read me the 6-digit code to confirm your identity",
    "Comparta el código de verificación que le enviamos",
    "Add your card to Apple Pay to keep your account active.",
    "Agregue su tarjeta a su billetera digital para verificarla",
    "You have an unpaid toll. Pay now at https://tolls.example.com",
    "Scan the QR code to pay the postage fee for your package",
    "Tiene un peaje pendiente. Pague en este enlace.",
  ]) {
    it(`enforces high risk in both languages: ${phrase}`, () => {
      const result = applySeasonalRules(base, phrase);
      expect(result.score).toBe(75);
      expect(result.urgency).toBe("high");
      expect(result.flags.length).toBe(result.flags_es.length);
      expect(result.flags.length).toBeGreaterThan(0);
    });
  }
  it("treats a toll request with a hidden email link as high risk", () => {
    expect(tollOrPostageWarning("Your toll payment is due. Pay here.", true)).toBe(true);
    expect(applySeasonalRules(base, "Your toll payment is due. Pay here.", true).score).toBe(75);
  });
  it("preserves a critical result", () => {
    expect(applySeasonalRules({ ...base, score: 95, urgency: "critical" }, "Reply with your security code").urgency).toBe("critical");
  });
  it("does not flag safety reminders or ordinary messages", () => {
    expect(verificationCodeWarning("Your verification code is 123456. Never share this code with anyone.")).toBe(false);
    expect(verificationCodeWarning("Nunca comparta su código de verificación.")).toBe(false);
    expect(digitalWalletWarning("Your new card is on its way.")).toBe(false);
    expect(tollOrPostageWarning("Your toll receipt is attached.")).toBe(false);
    expect(applySeasonalRules(base, "Your order will arrive tomorrow.").score).toBe(10);
  });
});
