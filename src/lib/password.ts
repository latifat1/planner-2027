// Password rules for NEW passwords (sign-up, and password change if one is added).
// Sign-in never checks them: existing accounts keep working with their old password.
// Pure module: used by the sign-up form (live feedback), the Server Action (the real
// check) and `npm test`. Keep in line with Supabase Auth settings (see CLAUDE.md).

export const PASSWORD_MIN_LENGTH = 10;
/** Supabase (bcrypt) ignores what comes after 72 bytes. */
export const PASSWORD_MAX_LENGTH = 72;

/** Obvious words, compared without accents, case, spaces or punctuation. */
const OBVIOUS_WORDS = ["planner", "2027", "password", "motdepasse"];

export type PasswordStrength = "faible" | "moyen" | "solide";

export type PasswordCheck = {
  /** Precise French messages, in the order they should be fixed. Empty = accepted. */
  issues: string[];
  strength: PasswordStrength;
  /** 0 (empty) to 3 (solide), for the meter. */
  score: 0 | 1 | 2 | 3;
};

/** "Mot-de-Passe" → "motdepasse", "Éléa" → "elea". */
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function checkPassword(password: string, context: { email?: string } = {}): PasswordCheck {
  const issues: string[] = [];
  const length = [...password].length;

  if (length < PASSWORD_MIN_LENGTH) {
    const missing = PASSWORD_MIN_LENGTH - length;
    issues.push(`Utilise au moins ${PASSWORD_MIN_LENGTH} caractères (encore ${missing}).`);
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH) {
    issues.push(`Utilise ${PASSWORD_MAX_LENGTH} caractères au maximum.`);
  }
  // a–z / A–Z, like Supabase Auth's "lowercase, uppercase letters and digits" option:
  // an accented capital alone (É) would be accepted here and refused by Supabase.
  if (!/[a-z]/.test(password)) issues.push("Ajoute au moins une minuscule (a–z).");
  if (!/[A-Z]/.test(password)) issues.push("Ajoute au moins une majuscule (A–Z).");
  if (!/\d/.test(password)) issues.push("Ajoute au moins un chiffre.");

  const flat = normalize(password);
  const word = OBVIOUS_WORDS.find((w) => flat.includes(w));
  if (word) issues.push(`Évite les mots trop évidents comme « ${word} ».`);

  const email = (context.email ?? "").trim().toLowerCase();
  const local = normalize(email.split("@")[0] ?? "");
  if (email && (password.toLowerCase().includes(email) || (local.length >= 3 && flat.includes(local)))) {
    issues.push("N'utilise pas ton adresse e-mail dans ton mot de passe.");
  }

  if (!password) return { issues, strength: "faible", score: 0 };
  if (issues.length) return { issues, strength: "faible", score: 1 };
  const symbol = /[^\p{L}\d]/u.test(password);
  const strong = length >= 14 || (length >= 12 && symbol);
  return strong ? { issues, strength: "solide", score: 3 } : { issues, strength: "moyen", score: 2 };
}
