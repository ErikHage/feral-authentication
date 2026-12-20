// The service's rules for a password being set, checked here too so a field
// can say what is wrong before anything is sent. The service checks them again

export const MIN_PASSWORD_CHARACTERS = 12;

// bcrypt reads only the first 72 bytes, so the service refuses a longer one
export const MAX_PASSWORD_BYTES = 72;

// Characters as a person sees them, so an emoji is one: a string's length counts it as two
const characters = value => [...(value ?? '')].length;
const bytes = value => new TextEncoder().encode(value ?? '').length;

/** Vuetify rules for a new password. Pair them with `required`, which says when one is missing. */
export const newPasswordRules = [
    value => characters(value) >= MIN_PASSWORD_CHARACTERS
        || `At least ${MIN_PASSWORD_CHARACTERS} characters`,
    value => bytes(value) <= MAX_PASSWORD_BYTES
        || `Too long: at most ${MAX_PASSWORD_BYTES} bytes`,
];
