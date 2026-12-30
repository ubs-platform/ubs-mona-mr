import { smtpUrl } from './smtp-url';

describe('smtpUrl', () => {
  const url = (user: string, password: string, port?: string) =>
    new URL(
      smtpUrl({
        UNOTIFY_MAIL_SERVER_HOST: 'mail.example.com',
        UNOTIFY_MAIL_SERVER_PORT: port,
        UNOTIFY_MAIL_SERVER_UNAME: user,
        UNOTIFY_MAIL_SERVER_PW: password,
      }),
    );

  it.each(["a'b #c", 'p@ss/w:rd?', '100%', 'şifre😀', 'plain'])(
    'keeps the password %s usable',
    (password) => {
      const parsed = url('me@example.com', password, '587');
      expect(parsed.host).toBe('mail.example.com:587');
      expect(decodeURIComponent(parsed.username)).toBe('me@example.com');
      expect(decodeURIComponent(parsed.password)).toBe(password);
    },
  );

  it('does not escape a value twice', () => {
    expect(url('me', 'a%23b').password).toBe('a%23b');
  });
});
