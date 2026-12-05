// Jest bu repoda @nestjs/* ESM paketlerini yükleyemiyor; framework bağımlılıklarını sahteliyoruz.
jest.mock('@nestjs/common', () => {
    class BadRequestException extends Error {
        constructor(public response: unknown) {
            super('bad-request');
        }
    }
    return {
        Injectable: () => () => undefined,
        Inject: () => () => undefined,
        BadRequestException,
        NotFoundException: class NotFoundException extends Error {},
    };
});
jest.mock('@ubs-platform/social-common', () => ({}), { virtual: true });

import { CommentFilterService } from './comment-filter.service';

const ok = { pattern: 'abc', type: 'STRING', flag: 'f', action: 'FLAG_ONLY' };

function setup(replaceFails = false) {
    const patterns: any = {
        replaceAll: jest.fn().mockImplementation(async () => {
            if (replaceFails) throw new Error('db down');
            return 3;
        }),
    };
    return { svc: new CommentFilterService(patterns), patterns };
}

describe('CommentFilterService.importReplace', () => {
    it('does not touch the DB when any item is invalid', async () => {
        const { svc, patterns } = setup();
        await expect(
            svc.importReplace([ok, { ...ok, type: 'REGEX', pattern: '(' }]),
        ).rejects.toMatchObject({
            response: {
                message: 'import-invalid',
                errors: [{ index: 1, code: 'regex-invalid' }],
            },
        });
        expect(patterns.replaceAll).not.toHaveBeenCalled();
    });

    it('replaces all patterns with the normalized items', async () => {
        const { svc, patterns } = setup();
        const res = await svc.importReplace({
            version: 1,
            patterns: [ok, { ...ok, action: 'DROP', flag: 'ignored' }],
        });
        expect(res).toEqual({ imported: 2, removed: 3 });
        const items = patterns.replaceAll.mock.calls[0][0];
        expect(items).toHaveLength(2);
        expect(items[0].flag).toBe('f');
        expect(items[1].flag).toBeUndefined(); // DROP'ta flag saklanmaz
    });

    it('propagates a failed replace', async () => {
        const { svc } = setup(true);
        await expect(svc.importReplace([ok])).rejects.toThrow('db down');
    });
});
