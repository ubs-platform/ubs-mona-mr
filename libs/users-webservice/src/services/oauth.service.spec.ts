/// <reference types="jest" />
import { UBSUsersErrorConsts } from '@ubs-platform/users-common';
import { CryptoOp } from '../util/crypto-op';
import { OAuthIdentity } from '../oauth/oauth-provider';
import { OAuthService } from './oauth.service';

const identity: OAuthIdentity = {
    provider: 'google',
    subject: 'g-1',
    email: 'ali@example.com',
    emailVerified: true,
    name: 'Ali',
    surname: 'Veli',
};


describe('OAuthService', () => {
    let users: any;
    let links: any;
    let sessions: any;
    let provider: { name: string; verify: jest.Mock };
    let userService: any;
    let authService: any;
    let service: OAuthService;

    beforeEach(() => {
        users = {
            findById: jest.fn(),
            findOneByEmail: jest.fn().mockResolvedValue(null),
            existsByUsername: jest.fn().mockResolvedValue(false),
        };
        links = {
            findByProviderSubject: jest.fn().mockResolvedValue(null),
            create: jest.fn(),
            save: jest.fn(),
            deleteById: jest.fn(),
        };
        sessions = {
            create: jest.fn(async (fields: any) => ({
                _id: 'session-1',
                linkAttempts: 0,
                ...fields,
            })),
            findActive: jest.fn(),
            incrementLinkAttempt: jest.fn(),
            deleteById: jest.fn(),
        };
        provider = {
            name: 'google',
            verify: jest.fn().mockResolvedValue(identity),
        };
        userService = { saveNewUser: jest.fn() };
        authService = {
            issueToken: jest.fn((userId: any) => ({ token: `token-${userId}` })),
        };
        service = new OAuthService(
            users,
            links,
            sessions,
            { find: (name: string) => (name === 'google' ? provider : undefined) } as any,
            userService,
            authService,
        );
    });

    describe('login', () => {
        it('logs in a linked account', async () => {
            const link = { userId: 'u1' };
            links.findByProviderSubject.mockResolvedValue(link);
            users.findById.mockResolvedValue({ _id: 'u1', active: true });

            const result = await service.login('google', 'cred');

            expect(result).toEqual({
                status: 'LOGGED_IN',
                provider: 'google',
                token: 'token-u1',
            });
            expect(links.save).toHaveBeenCalledWith(link);
            expect(sessions.create).not.toHaveBeenCalled();
        });

        it('refuses a linked account whose user is suspended', async () => {
            links.findByProviderSubject.mockResolvedValue({ userId: 'u1' });
            users.findById.mockResolvedValue({
                _id: 'u1',
                active: true,
                suspended: true,
            });

            await expect(service.login('google', 'cred')).rejects.toMatchObject({
                key: UBSUsersErrorConsts.USER_INACTIVE,
            });
        });

        it('asks for a password when the e-mail already has a user', async () => {
            users.findOneByEmail.mockResolvedValue({ _id: 'u2' });

            const result = await service.login('google', 'cred');

            expect(result.status).toBe('LINK_REQUIRED');
            expect(result.sessionKey).toBe('session-1');
            expect(result.token).toBeUndefined();
            expect(sessions.create).toHaveBeenCalledWith(
                expect.objectContaining({ existingUserId: 'u2', subject: 'g-1' }),
            );
        });

        it('starts a registration for an unknown e-mail', async () => {
            const result = await service.login('google', 'cred');

            expect(result.status).toBe('REGISTER_REQUIRED');
            expect(result.prefill).toMatchObject({
                email: 'ali@example.com',
                name: 'Ali',
                surname: 'Veli',
                usernameSuggestion: 'ali',
            });
        });

        it('rejects an unverified e-mail', async () => {
            provider.verify.mockResolvedValue({ ...identity, emailVerified: false });

            await expect(service.login('google', 'cred')).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_EMAIL_NOT_VERIFIED,
            });
            expect(sessions.create).not.toHaveBeenCalled();
        });

        it('reports a credential the provider rejects', async () => {
            jest.spyOn(console, 'warn').mockImplementation(() => undefined);
            provider.verify.mockRejectedValue(new Error('bad signature'));

            await expect(service.login('google', 'cred')).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_INVALID_CREDENTIAL,
            });
        });

        it('rejects an unknown provider', async () => {
            await expect(service.login('github', 'cred')).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_PROVIDER_NOTFOUND,
            });
        });
    });

    describe('completeRegistration', () => {
        const form = {
            username: 'ali',
            password: 'secret',
            name: 'Ali',
            surname: 'Veli',
        };

        it('creates an active user with the session e-mail and links it', async () => {
            const session = {
                _id: 'session-1',
                provider: 'google',
                subject: 'g-1',
                email: 'ali@example.com',
            };
            sessions.findActive.mockResolvedValue(session);
            userService.saveNewUser.mockResolvedValue({ id: 'u3' });

            const result = await service.completeRegistration('session-1', form);

            expect(userService.saveNewUser).toHaveBeenCalledWith(
                expect.objectContaining({
                    primaryEmail: 'ali@example.com',
                    active: true,
                    password: 'secret',
                }),
            );
            expect(links.create).toHaveBeenCalledWith(
                expect.objectContaining({ userId: 'u3', subject: 'g-1' }),
            );
            expect(sessions.deleteById).toHaveBeenCalledWith('session-1');
            expect(result.token).toBe('token-u3');
        });

        it('requires a password', async () => {
            sessions.findActive.mockResolvedValue({ email: 'ali@example.com' });

            await expect(
                service.completeRegistration('session-1', { ...form, password: '' }),
            ).rejects.toMatchObject({ key: UBSUsersErrorConsts.EMPTY_DATA });
            expect(userService.saveNewUser).not.toHaveBeenCalled();
        });

        it('does not register through a link session', async () => {
            sessions.findActive.mockResolvedValue({
                email: 'ali@example.com',
                existingUserId: 'u2',
            });

            await expect(
                service.completeRegistration('session-1', form),
            ).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_SESSION_NOTFOUND,
            });
        });
    });

    describe('linkWithPassword', () => {
        let user: any;

        beforeEach(async () => {
            user = {
                _id: 'u2',
                active: true,
                passwordEncyripted: await CryptoOp.encryptPassword('right'),
            };
            users.findById.mockResolvedValue(user);
        });

        function session(linkAttempts: number) {
            return {
                _id: 'session-1',
                provider: 'google',
                subject: 'g-1',
                email: 'ali@example.com',
                existingUserId: 'u2',
                linkAttempts,
            };
        }

        it('links and logs in with the right password', async () => {
            sessions.incrementLinkAttempt.mockResolvedValue(session(1));

            const result = await service.linkWithPassword('session-1', 'right');

            expect(links.create).toHaveBeenCalledWith(
                expect.objectContaining({ userId: 'u2', subject: 'g-1' }),
            );
            expect(sessions.deleteById).toHaveBeenCalledWith('session-1');
            expect(result.token).toBe('token-u2');
        });

        it('rejects a wrong password without linking', async () => {
            sessions.incrementLinkAttempt.mockResolvedValue(session(1));

            await expect(
                service.linkWithPassword('session-1', 'wrong'),
            ).rejects.toMatchObject({
                key: UBSUsersErrorConsts.AUTHENTICATION_FAIL,
            });
            expect(links.create).not.toHaveBeenCalled();
        });

        it('ends the session after too many attempts', async () => {
            sessions.incrementLinkAttempt.mockResolvedValue(session(6));

            await expect(
                service.linkWithPassword('session-1', 'right'),
            ).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_TOO_MANY_ATTEMPTS,
            });
            expect(sessions.deleteById).toHaveBeenCalledWith('session-1');
            expect(links.create).not.toHaveBeenCalled();
        });
    });

    describe('linkToUser', () => {
        it('refuses a provider account linked to another user', async () => {
            links.findByProviderSubject.mockResolvedValue({ userId: 'other' });

            await expect(
                service.linkToUser('u1', 'google', 'cred'),
            ).rejects.toMatchObject({
                key: UBSUsersErrorConsts.OAUTH_ALREADY_LINKED,
            });
            expect(links.create).not.toHaveBeenCalled();
        });
    });
});
