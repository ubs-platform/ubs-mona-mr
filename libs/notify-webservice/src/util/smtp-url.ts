/**
 * Escapes a user name or password for the SMTP address, where characters such
 * as `#` and `/` would end it. Values that were already escaped by hand
 * (`%23`) stay as they are.
 */
function escapeCredential(value: string | undefined): string {
  return String(value).replace(
    /%(?![0-9a-f]{2})|[^%]/giu,
    encodeURIComponent,
  );
}

export function smtpUrl(env: NodeJS.ProcessEnv = process.env): string {
  const user = escapeCredential(env.UNOTIFY_MAIL_SERVER_UNAME);
  const password = escapeCredential(env.UNOTIFY_MAIL_SERVER_PW);
  const port = env.UNOTIFY_MAIL_SERVER_PORT;
  return `smtp://${user}:${password}@${env.UNOTIFY_MAIL_SERVER_HOST}${
    port ? ':' + port : ''
  }`;
}
