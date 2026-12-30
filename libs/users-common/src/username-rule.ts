/** Endings such as `gmail`, `.gmail.com` or `hotmail.com.tr`. */
const MAIL_PROVIDER_ENDING =
    /[._-]?(gmail|googlemail|hotmail|outlook|yahoo|icloud|yandex)([._-]?com)?([._-]?tr)?$/i;

/**
 * Whether a new username does not look like an e-mail address. People sign in
 * with either, so a username must not be mistaken for the address of someone
 * else. Existing accounts keep their usernames.
 */
export function isUsernameAllowed(username: string): boolean {
    return !username.includes('@') && !MAIL_PROVIDER_ENDING.test(username);
}

/** Removes a mail provider from the end, for suggesting a username. */
export function withoutMailProvider(username: string): string {
    return username.replace(MAIL_PROVIDER_ENDING, '');
}
