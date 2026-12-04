import { isLikelyOrganizationEmail } from "@/lib/auth";

// Misspellings of the big personal providers seen in real failed sign-ups (gamil.com, outlook.ocm) plus their
// common neighbours. A fixed list, not fuzzy matching: a real school domain must never be "corrected".
const DOMAIN_TYPOS: Readonly<Record<string, string>> = {
  "gamil.com": "gmail.com", "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com",
  "gmaill.com": "gmail.com", "gnail.com": "gmail.com", "gmail.co": "gmail.com", "gmail.cm": "gmail.com",
  "gmail.con": "gmail.com", "gmail.om": "gmail.com", "gmail.comm": "gmail.com", "gmail.ocm": "gmail.com",
  "gmali.com": "gmail.com", "gamil.co": "gmail.com", "gmail.coom": "gmail.com",
  "outlook.ocm": "outlook.com", "outlook.co": "outlook.com", "outlook.con": "outlook.com", "outlok.com": "outlook.com",
  "outllok.com": "outlook.com", "otulook.com": "outlook.com",
  "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmail.co": "hotmail.com", "hotmail.con": "hotmail.com",
  "hotamil.com": "hotmail.com", "hotmai.com": "hotmail.com",
  "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "yahoo.co": "yahoo.com", "yahoo.con": "yahoo.com",
  "icloud.co": "icloud.com", "icloud.con": "icloud.com", "iclod.com": "icloud.com", "icoud.com": "icloud.com",
};

export type EmailHint = { kind: "typo"; suggestion: string } | { kind: "school" } | null;

/** A gentle hint for a typed email: a likely typo fix first, else a note that school inboxes can hold our mail. */
export function emailHint(value: string): EmailHint {
  const email = value.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return null;
  const fixed = DOMAIN_TYPOS[domain];
  if (fixed) return { kind: "typo", suggestion: `${local}@${fixed}` };
  return isLikelyOrganizationEmail(email) ? { kind: "school" } : null;
}
