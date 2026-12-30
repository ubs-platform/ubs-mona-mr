import { EmailService } from './email.service';

describe('EmailService', () => {
    const mail = {
        to: 'a@example.com',
        subject: 's',
        templateName: 't',
        specialVariables: {},
    };
    let sendMail: jest.Mock;
    let service: EmailService;

    beforeEach(() => {
        jest.spyOn(console, 'info').mockImplementation();
        jest.spyOn(console, 'warn').mockImplementation();
        sendMail = jest.fn();
        service = new EmailService(
            { sendMail } as any,
            { globalVariableApply: async ({ text }: any) => text } as any,
            { fetchAll: async () => [{ htmlContent: 'x' }] } as any,
        );
    });

    afterEach(() => jest.restoreAllMocks());

    it.each([
        ['no expiry', undefined, 1],
        ['a future expiry', 60_000, 1],
        ['a past expiry', -60_000, 0],
    ])('with %s', async (_name, offset, calls) => {
        await service.sendWithTemplate({
            ...mail,
            expiresAt:
                offset === undefined
                    ? undefined
                    : new Date(Date.now() + offset).toISOString(),
        });
        expect(sendMail).toHaveBeenCalledTimes(calls);
    });

    it('prefers the template with exactly the requested name', async () => {
        service = new EmailService(
            { sendMail } as any,
            { globalVariableApply: async ({ text }: any) => text } as any,
            {
                fetchAll: async () => [
                    { name: 't-changed', htmlContent: 'wrong' },
                    { name: 't', htmlContent: 'right' },
                ],
            } as any,
        );
        await service.sendWithTemplate(mail);
        expect(sendMail.mock.calls[0][0].html).toBe('right');
    });

    it('rethrows SMTP failures so the event is retried', async () => {
        sendMail.mockRejectedValue(new Error('smtp down'));
        await expect(service.sendWithTemplate(mail)).rejects.toThrow('smtp down');
    });
});
