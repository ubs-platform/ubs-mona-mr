import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { API_KEY_PREFIX, UserAuthBackendDTO } from '@ubs-platform/users-common';
import { createHash } from 'node:crypto';
import { UserService } from '../service/user.service';

export const API_KEY_STRATEGY = 'ubs-api-key';

type Done = (err: unknown, user?: UserAuthBackendDTO | null) => void;

/** Passport strategy that reads an API key from the bearer token. */
class BearerApiKeyStrategy {
    // Added by passport for each request.
    declare success: (user: unknown) => void;
    declare fail: (challenge?: string) => void;
    declare error: (err: unknown) => void;

    constructor(private verify: (key: string, done: Done) => void) {}

    authenticate(req: { headers: { authorization?: string } }) {
        const token = /^Bearer (\S+)$/i.exec(
            req.headers.authorization ?? '',
        )?.[1];
        if (!token?.startsWith(API_KEY_PREFIX)) {
            return this.fail();
        }
        this.verify(token, (err, user) => {
            if (err) return this.error(err);
            if (!user) return this.fail('Invalid API key');
            this.success(user);
        });
    }
}

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(
    BearerApiKeyStrategy,
    API_KEY_STRATEGY,
) {
    constructor(private userService: UserService) {
        super();
    }

    async validate(key: string): Promise<UserAuthBackendDTO | null> {
        // Only the hash leaves this process, so keys never reach the broker.
        return this.userService.findUserByApiKeyHash(
            createHash('sha256').update(key).digest('hex'),
        );
    }
}
