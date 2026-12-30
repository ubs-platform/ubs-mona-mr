import { isUsernameAllowed, withoutMailProvider } from './username-rule';

describe('username rule', () => {
    it.each([
        'kyle@example.com',
        '@kyle',
        'kyle.gmail',
        'kylegmail',
        'kyle.gmail.com',
        'KyleGmailCom',
        'kyle_hotmail.com',
        'kyle.outlook.com.tr',
    ])('rejects %s', (name) => expect(isUsernameAllowed(name)).toBe(false));

    it.each([
        'kyle',
        'gmailci',
        'kyle.com',
        'svc-fatura-botu-9478a435',
        'mail.kyle',
    ])('accepts %s', (name) => expect(isUsernameAllowed(name)).toBe(true));

    it('removes the provider from a suggestion', () => {
        expect(withoutMailProvider('kyle.gmail')).toBe('kyle');
        expect(withoutMailProvider('gmail')).toBe('');
        expect(withoutMailProvider('kyle')).toBe('kyle');
    });
});
