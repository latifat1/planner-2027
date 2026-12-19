// npm test — rules for new passwords (sign-up).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkPassword } from "./password.ts";

describe("checkPassword", () => {
  it("precise messages for each missing rule", () => {
    assert.deepEqual(checkPassword("abc").issues, [
      "Utilise au moins 10 caractères (encore 7).",
      "Ajoute au moins une majuscule (A–Z).",
      "Ajoute au moins un chiffre.",
    ]);
    assert.deepEqual(checkPassword("ABCDEFGHIJ1").issues, ["Ajoute au moins une minuscule (a–z)."]);
    assert.deepEqual(checkPassword("abcdefghij1").issues, ["Ajoute au moins une majuscule (A–Z)."]);
    assert.deepEqual(checkPassword("Abcdefghijk").issues, ["Ajoute au moins un chiffre."]);
  });

  it("10 characters minimum, 72 bytes maximum", () => {
    assert.equal(checkPassword("Soleil8ab").issues.length, 1); // 9 characters
    assert.deepEqual(checkPassword("Soleil8abc").issues, []); // 10
    assert.deepEqual(checkPassword("Aa1" + "x".repeat(70)).issues, ["Utilise 72 caractères au maximum."]);
  });

  it("only a–z / A–Z count, like Supabase Auth", () => {
    assert.deepEqual(checkPassword("ÉÉÉÉété1234").issues, ["Ajoute au moins une majuscule (A–Z)."]);
    assert.deepEqual(checkPassword("ÉtéAble1234").issues, []);
  });

  it("refuses obvious words, whatever the case, accents or separators", () => {
    for (const pw of ["Planner2027abc", "MonPLANNER9xy", "Soleil2027ab", "Password123A", "Mot-de-Passe9x"]) {
      assert.ok(checkPassword(pw).issues.some((m) => m.startsWith("Évite les mots trop évidents")), pw);
    }
  });

  it("refuses the e-mail address (or its name part)", () => {
    const email = "lea.martin@mail.fr";
    const msg = "N'utilise pas ton adresse e-mail dans ton mot de passe.";
    assert.ok(checkPassword("Lea.Martin42x", { email }).issues.includes(msg));
    assert.ok(checkPassword("xLEAMARTIN9", { email }).issues.includes(msg));
    assert.deepEqual(checkPassword("Riviere42Bleue", { email }).issues, []);
    // A very short name part is not a reason to refuse.
    assert.deepEqual(checkPassword("Soleil8abc", { email: "ab@mail.fr" }).issues, []);
  });

  it("strength: faible / moyen / solide", () => {
    assert.deepEqual([checkPassword("").strength, checkPassword("").score], ["faible", 0]);
    assert.deepEqual([checkPassword("abc").strength, checkPassword("abc").score], ["faible", 1]);
    assert.equal(checkPassword("Soleil8abc").strength, "moyen");
    assert.equal(checkPassword("Soleil8abcdefg").strength, "solide"); // 14
    assert.equal(checkPassword("Soleil8ab#cd").strength, "solide"); // 12 + symbol
    assert.equal(checkPassword("Soleil8abcd").strength, "moyen"); // 11, no symbol
  });
});
