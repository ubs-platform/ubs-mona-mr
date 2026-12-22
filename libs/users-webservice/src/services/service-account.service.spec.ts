/// <reference types="jest" />
import { createHash } from 'node:crypto';
import { ServiceAccountService } from './service-account.service';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

describe('ServiceAccountService', () => {
    const account = { _id: 'svc1', kind: 'SERVICE', name: 'Bot', username: 'svc-bot' };
    const admin = { id: 'admin1' } as any;
    let users: any;
    let apiKeys: any;
    let userService: any;
    let cacheman: any;
    let service: ServiceAccountService;

    beforeEach(() => {
        users = {
            newModel: jest.fn(() => ({})),
            save: jest.fn(async (u: any) => ({ _id: 'svc1', ...u })),
            findServiceAccount: jest.fn().mockResolvedValue(account),
        };
        apiKeys = {
            create: jest.fn(async (f: any) => ({ _id: 'k1', ...f })),
            findActiveByHash: jest.fn(),
            revoke: jest.fn(),
            touch: jest.fn().mockResolvedValue(undefined),
        };
        userService = {
            findUserAuthBackend: jest.fn(),
            invalidateAuthCache: jest.fn(),
        };
        cacheman = {
            getOrCallAsync: jest.fn((_key: string, cb: () => any) => cb()),
            invalidateStr: jest.fn(),
        };
        service = new ServiceAccountService(users, apiKeys, userService, cacheman);
    });

    it('creates an account without password or roles', async () => {
        const dto = await service.create({ name: ' Fatura İşçisi ' });

        expect(dto.name).toBe('Fatura İşçisi');
        expect(dto.username).toMatch(/^svc-fatura-iscisi-[0-9a-f]{8}$/);
        const saved = users.save.mock.calls[0][0];
        expect(saved).toMatchObject({ kind: 'SERVICE', roles: [], active: true });
        expect(saved.passwordEncyripted).toBeUndefined();
        expect(saved.primaryEmail).toMatch(/@service\.invalid$/);
    });

    it('returns the key once and stores only its hash', async () => {
        const created = await service.createKey(
            'svc1',
            { name: 'ci', scopes: ['postral.invoice:write', 'postral.invoice:write'] },
            admin,
        );

        expect(created.key).toMatch(/^ubs_[\w-]{43}$/);
        expect(created.scopes).toEqual(['postral.invoice:write']);
        const stored = apiKeys.create.mock.calls[0][0];
        expect(stored.keyHash).toBe(sha256(created.key));
        expect(JSON.stringify(stored)).not.toContain(created.key);
    });

    it.each([[[]], [undefined], [['*']], [['invoice']], [[1]]])(
        'rejects invalid scopes %p',
        async (scopes: any) => {
            await expect(
                service.createKey('svc1', { name: 'x', scopes }, admin),
            ).rejects.toThrow('invalid-scopes');
        },
    );

    it.each(['2001-01-01', 'nonsense'])('rejects expiry %p', async (expiresAt) => {
        await expect(
            service.createKey('svc1', { name: 'x', scopes: ['a:read'], expiresAt }, admin),
        ).rejects.toThrow('invalid-expires-at');
    });

    it('does not create keys for human users', async () => {
        users.findServiceAccount.mockResolvedValue(null);
        await expect(
            service.createKey('human', { name: 'x', scopes: ['a:read'] }, admin),
        ).rejects.toThrow('service-account-not-found');
    });

    it('resolves a key to its account, never with ADMIN', async () => {
        apiKeys.findActiveByHash.mockResolvedValue({ _id: 'k1', userId: 'svc1', scopes: ['a:read'] });
        userService.findUserAuthBackend.mockResolvedValue({
            id: 'svc1', kind: 'SERVICE', roles: ['ADMIN', 'EDITOR'],
        });

        expect(await service.verifyKeyHash('h')).toMatchObject({
            id: 'svc1',
            roles: ['EDITOR'],
            apiKey: { id: 'k1', scopes: ['a:read'] },
        });
        expect(apiKeys.touch).toHaveBeenCalled();
    });

    it.each([[null], [{ id: 'u', kind: 'HUMAN', roles: [] }]])(
        'rejects a key whose user is %p',
        async (user) => {
            apiKeys.findActiveByHash.mockResolvedValue({ _id: 'k1', userId: 'u', scopes: [] });
            userService.findUserAuthBackend.mockResolvedValue(user);
            expect(await service.verifyKeyHash('h')).toBeNull();
        },
    );

    it('drops the cached verification when a key is revoked', async () => {
        apiKeys.revoke.mockResolvedValue({ _id: 'k1', keyHash: 'h', scopes: [], revokedAt: new Date() });
        await service.revokeKey('svc1', 'k1');
        expect(cacheman.invalidateStr).toHaveBeenCalledWith('apikey-verify h');
    });
});
