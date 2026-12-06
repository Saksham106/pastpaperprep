/**
 * One layout for PastPaperPrep emails sent to people outside the app (parents first).
 * Table-based with inline styles so Gmail, Outlook and Apple Mail agree; readable on a phone
 * (viewport + 17px body); every value interpolated into HTML must already be escaped.
 */

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

const SITE = "https://pastpaperprep.com";
export const EMAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
export const EMAIL_COLOURS = {
  page: "#f4f1ea",
  card: "#ffffff",
  line: "#e6e2d8",
  ink: "#191917",
  body: "#2b2a27",
  muted: "#66645f",
  cobalt: "#2f5bea",
  cobaltSoft: "#eef2ff",
  success: "#2f7052",
  successSoft: "#e3f0e8",
  amber: "#b7791f",
  danger: "#c2410c",
} as const;
const C = EMAIL_COLOURS;

/** Big heading at the top of the card. */
export const emailHeading = (text: string) =>
  `<h1 style="margin:0 0 8px;font-family:${EMAIL_FONT};font-size:27px;line-height:1.25;font-weight:700;letter-spacing:-0.01em;color:${C.ink}">${escapeHtml(text)}</h1>`;

/** A body paragraph; `html` must already be escaped. */
export const emailParagraph = (html: string, { muted = false, size = 17, margin = "0 0 16px" }: { muted?: boolean; size?: number; margin?: string } = {}) =>
  `<p style="margin:${margin};font-family:${EMAIL_FONT};font-size:${size}px;line-height:1.6;color:${muted ? C.muted : C.body}">${html}</p>`;

/** Short list with green ticks, for "what you get". */
export const emailTicks = (lines: readonly string[]) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px">${lines.map((line) =>
  `<tr><td width="30" valign="top" style="padding:3px 0 9px"><div style="width:22px;height:22px;border-radius:11px;background:${C.successSoft};color:${C.success};font-family:${EMAIL_FONT};font-size:13px;font-weight:700;line-height:22px;text-align:center">&#10003;</div></td>`
  + `<td valign="top" style="padding:2px 0 9px;font-family:${EMAIL_FONT};font-size:17px;line-height:1.5;color:${C.body}">${escapeHtml(line)}</td></tr>`).join("")}</table>`;

/** Full-width button that survives Outlook (the cell carries the colour, the link the padding). */
export const emailButton = (url: string, label: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 22px"><tr><td align="center" bgcolor="${C.cobalt}" style="border-radius:12px;background:${C.cobalt}">`
  + `<a href="${escapeHtml(url)}" style="display:block;padding:16px 24px;font-family:${EMAIL_FONT};font-size:17px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(label)}</a></td></tr></table>`;

/** A tinted panel; `html` must already be escaped. */
export const emailPanel = (html: string, { tint = C.cobaltSoft, margin = "0 0 22px" }: { tint?: string; margin?: string } = {}) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:${margin}"><tr><td style="padding:18px 20px;border-radius:14px;background:${tint}">${html}</td></tr></table>`;

/** A quote from a real, consented testimonial. */
export const emailQuote = (quote: { quote: string; name: string; detail: string }) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px"><tr><td style="padding:2px 0 2px 16px;border-left:3px solid ${C.line}">`
  + `<p style="margin:0 0 6px;font-family:${EMAIL_FONT};font-size:16px;line-height:1.55;font-style:italic;color:${C.body}">&ldquo;${escapeHtml(quote.quote)}&rdquo;</p>`
  + `<p style="margin:0;font-family:${EMAIL_FONT};font-size:14px;line-height:1.4;color:${C.muted}"><strong style="color:${C.ink}">${escapeHtml(quote.name)}</strong> &middot; ${escapeHtml(quote.detail)}</p></td></tr></table>`;

export const emailDivider = () => `<div style="height:1px;line-height:1px;font-size:1px;background:${C.line};margin:6px 0 20px">&nbsp;</div>`;

/**
 * The whole document. `preheader` is the grey preview line inboxes show after the subject.
 * `footer` (escaped HTML) sits under the card, above the support address.
 */
export function emailDocument({ title, preheader, body, footer }: { title: string; preheader: string; body: string; footer?: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
<style>@media (max-width:520px){.ppp-card{padding:26px 20px!important}.ppp-outer{padding:20px 12px 28px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${escapeHtml(preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" class="ppp-outer" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 4px 18px"><a href="${SITE}" style="text-decoration:none;color:${C.ink}"><img src="${SITE}/email/logo-96.png" width="32" height="32" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:9px"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-family:${EMAIL_FONT};font-size:18px;font-weight:700;letter-spacing:-0.01em;color:${C.ink}">PastPaperPrep</span></a></td></tr>
<tr><td class="ppp-card" style="padding:34px 36px;background:${C.card};border:1px solid ${C.line};border-radius:18px">
${body}
</td></tr>
<tr><td style="padding:18px 8px 0;font-family:${EMAIL_FONT};font-size:14px;line-height:1.6;color:${C.muted}">
${footer ? `<p style="margin:0 0 8px">${footer}</p>` : ""}<p style="margin:0">Questions? <a href="mailto:hello@pastpaperprep.com" style="color:${C.muted}">hello@pastpaperprep.com</a></p>
</td></tr>
</table></td></tr></table>
</body></html>`;
}
