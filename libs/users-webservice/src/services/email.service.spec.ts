import { EmailService } from './email.service';

describe('EmailService', () => {
    const user = { primaryEmail: 'a@example.com', name: 'A', surname: 'B' } as any;

    it('uses the expiring subject only when an expiry is given', () => {
        const emit = jest.fn();
        const service = new EmailService({ emit } as any);
        const exp = new Date();

        service.sendEmail(user, 's', 't', {}, exp);
        service.sendEmail(user, 's', 't', {});

        expect(emit).toHaveBeenNthCalledWith(1, 'email-expiring',
            expect.objectContaining({ expiresAt: exp.toISOString() }));
        expect(emit).toHaveBeenNthCalledWith(2, 'email-reset',
            expect.objectContaining({ expiresAt: undefined }));
    });
});
