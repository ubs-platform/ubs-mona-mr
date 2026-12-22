/// <reference types="jest" />
import { Controller, Get, INestApplication, Put, UseGuards } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { Roles, RolesGuard } from '@ubs-platform/users-roles';
import { createHash } from 'node:crypto';
import { sign } from 'jsonwebtoken';
import { UserService } from '../service/user.service';
import { ApiKeyStrategy } from '../strategies/api-key.strategy';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { CurrentUser } from '../current-user-decorator';
import { ApiKeyAccess } from './api-key-access';
import { JwtAuthGuard } from './jwt.guard';
import { UserIntercept } from './user-intercept';

jest.mock('@ubs-platform/users-consts', () => ({
    JwtConstants: { SECRET_JWT: 'test-secret' },
}));

const KEY = 'ubs_valid';
const JWT = sign({ userId: 'human' }, 'test-secret');

@Controller()
class TestController {
    @Get('open') @ApiKeyAccess('thing:read')
    open(@CurrentUser() u: any) { return { id: u.id }; }

    @Get('other') @ApiKeyAccess('thing:write')
    other() { return {}; }

    @Put('file/:type') @ApiKeyAccess('file.{type}:write')
    file() { return {}; }

    @Get('jwt-only') @UseGuards(JwtAuthGuard)
    jwtOnly() { return {}; }

    @Get('optional') @UseGuards(UserIntercept)
    optional(@CurrentUser() u: any) { return { anonymous: !u }; }
}

@Controller('admin') @Roles(['ADMIN'])
class AdminController {
    @Get() @UseGuards(JwtAuthGuard, RolesGuard)
    get() { return {}; }
}

describe('ApiKeyAccess', () => {
    let app: INestApplication;
    let base: string;
    const users = {
        findUserAuth: jest.fn(async (id: string) => ({ id, roles: [] as string[] })),
        findUserByApiKeyHash: jest.fn(async (hash: string) =>
            hash === createHash('sha256').update(KEY).digest('hex')
                ? { id: 'bot', roles: [], apiKey: { id: 'k', scopes: ['thing:read', 'file.postral_invoice:write'] } }
                : null,
        ),
    };

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
            controllers: [TestController, AdminController],
            providers: [JwtStrategy, ApiKeyStrategy, { provide: UserService, useValue: users }],
        }).compile();
        app = module.createNestApplication();
        await app.listen(0, '127.0.0.1');
        base = await app.getUrl();
    });
    afterAll(() => app?.close());

    const call = (path: string, token?: string, method = 'GET') =>
        fetch(`${base}/${path}`, {
            method,
            headers: token ? { authorization: `Bearer ${token}` } : {},
        });

    it('accepts a key with the scope and acts as its account', async () => {
        const res = await call('open', KEY);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ id: 'bot' });
    });
    it('still accepts a session token', async () => {
        const res = await call('open', JWT);
        expect(await res.json()).toEqual({ id: 'human' });
    });
    it('answers 403 when the scope is missing', async () => {
        expect((await call('other', KEY)).status).toBe(403);
    });
    it('answers 401 to unknown keys and anonymous calls', async () => {
        expect((await call('open', 'ubs_wrong')).status).toBe(401);
        expect((await call('open')).status).toBe(401);
    });
    it('resolves route parameters in the scope', async () => {
        expect((await call('file/POSTRAL_INVOICE', KEY, 'PUT')).status).toBe(200);
        expect((await call('file/PROFILE_PHOTO', KEY, 'PUT')).status).toBe(403);
    });
    it('leaves other guards closed to keys', async () => {
        expect((await call('jwt-only', KEY)).status).toBe(401);
        expect(await (await call('optional', KEY)).json()).toEqual({ anonymous: true });
    });
    it('enforces roles declared on the controller class', async () => {
        expect((await call('admin', JWT)).status).toBe(403);
        users.findUserAuth.mockResolvedValueOnce({ id: 'a', roles: ['ADMIN'] });
        expect((await call('admin', JWT)).status).toBe(200);
    });
});
