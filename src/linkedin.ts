/**
 * A LinkedIn profile, as the handle after `linkedin.com/in/`. People paste whatever their browser or the app's share
 * sheet gives them — `https://www.linkedin.com/in/jane-doe-123/?trk=…`, `uk.linkedin.com/in/jane#about`, `@jane` — so
 * every shape is read down to the one thing the field keeps: `jane-doe-123`.
 */

/** What a handle may be made of, once percent-encoded: LinkedIn's own letters, digits, `-` and `_`, and `%`/`.`. */
const HANDLE_CHARS = /^[A-Za-z0-9\-_%.]+$/;
/** LinkedIn's own bounds on a custom profile URL. */
export const LINKEDIN_HANDLE_MIN = 3;
export const LINKEDIN_HANDLE_MAX = 100;

export interface LinkedinHandle {
  /** The profile's handle, decoded (`jane-doe-123`, `jörg`); null when the text holds none. */
  handle: string | null;
  /** The text is a LinkedIn link, but not to a person's profile (a company page, a post, the feed). */
  notProfile: boolean;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** A handle as kept: whitespace and `@` gone; null when what is left is not made of a handle's characters. */
function clean(text: string): string | null {
  const value = decode(text).replace(/[\s@]+/g, "");
  if (!value) return null;
  return HANDLE_CHARS.test(encodeURIComponent(value)) ? value : null;
}

/**
 * The handle in whatever was typed or pasted: the segment after `/in/` up to the next `/`, `?` or `#`, URL-decoded,
 * whitespace and `@` stripped — from a full link (with or without `https://`, `www.` or a country subdomain), a bare
 * `/in/<id>`, or a bare id. A LinkedIn link that is not a profile (`/company/acme`) is `notProfile`; anything else that
 * is not a handle (another site, stray punctuation) is `{ handle: null, notProfile: false }`.
 */
export function linkedinHandle(text: string): LinkedinHandle {
  const raw = (text ?? "").trim();
  if (!raw) return { handle: null, notProfile: false };
  // linkedin.com, www.linkedin.com, uk.linkedin.com — with or without a scheme, anywhere in the text.
  const isLinkedin = /(?:^|[/.@\s])linkedin\.com(?:[/?#:]|$)/i.test(raw);
  const bareProfile = /^\/?in\//i.test(raw);
  if (isLinkedin || bareProfile) {
    // "/in/jane", "in/jane" and every full link: the segment after the profile path.
    const profile = /(?:^|\/)in\/([^/?#\s]+)/i.exec(raw);
    if (profile) return { handle: clean(profile[1]), notProfile: false };
    // "linkedin.com/in/" with nothing after it yet is a profile link being written, not another kind of page.
    if (bareProfile || /\/in\/?(?:[?#].*)?$/i.test(raw)) return { handle: null, notProfile: false };
    return { handle: null, notProfile: isLinkedin };
  }
  // Some other address: not a handle, whatever its last segment says.
  if (/[/:]/.test(raw)) return { handle: null, notProfile: false };
  return { handle: clean(raw), notProfile: false };
}

/** A handle complete enough to send: 3–100 characters, each one a handle's own. */
export function linkedinHandleReady(text: string): boolean {
  const { handle } = linkedinHandle(text);
  if (!handle) return false;
  return handle.length >= LINKEDIN_HANDLE_MIN && handle.length <= LINKEDIN_HANDLE_MAX;
}

/** A company page, as opposed to any other LinkedIn page that is not a profile. */
export function isLinkedinCompany(text: string): boolean {
  return /linkedin\.com\/(?:company|showcase|school)\//i.test(text);
}
