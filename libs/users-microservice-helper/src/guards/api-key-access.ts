import {
    applyDecorators,
    ExecutionContext,
    ForbiddenException,
    Injectable,
    SetMetadata,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { UserAuthBackendDTO } from '@ubs-platform/users-common';
import { API_KEY_STRATEGY } from '../strategies/api-key.strategy';

const API_KEY_SCOPE_METADATA = 'ubs:api-key-scope';

@Injectable()
export class JwtOrApiKeyGuard extends AuthGuard([API_KEY_STRATEGY, 'jwt']) {
    override handleRequest(
        err: any,
        user: any,
        info: any,
        context: ExecutionContext,
        status?: any,
    ) {
        const authenticated = super.handleRequest(
            err,
            user,
            info,
            context,
            status,
        ) as UserAuthBackendDTO;
        const apiKey = authenticated.apiKey;
        if (apiKey) {
            const scope = resolveScope(context);
            if (!scope || !apiKey.scopes.includes(scope)) {
                throw new ForbiddenException('api-key-scope-missing');
            }
        }
        return authenticated as any;
    }
}

/** Fills `{param}` placeholders; undefined when the scope cannot be resolved. */
function resolveScope(context: ExecutionContext): string | undefined {
    const template: string | undefined = Reflect.getMetadata(
        API_KEY_SCOPE_METADATA,
        context.getHandler(),
    );
    const params = context.switchToHttp().getRequest().params ?? {};
    let complete = true;
    const scope = template?.replace(/\{(\w+)\}/g, (_, name) => {
        complete &&= !!params[name];
        return String(params[name]).toLowerCase();
    });
    return complete ? scope : undefined;
}

/**
 * Lets an endpoint be called with a session JWT, as `JwtAuthGuard` does, or
 * with an API key that has `scope`. Use it instead of
 * `@UseGuards(JwtAuthGuard)`; that guard rejects API keys. The scope only
 * opens the endpoint: role and ownership checks still apply.
 *
 * `{name}` in the scope is replaced by that route parameter in lower case,
 * e.g. `file.{type}:write`.
 */
export const ApiKeyAccess = (scope: string) =>
    applyDecorators(
        SetMetadata(API_KEY_SCOPE_METADATA, scope),
        UseGuards(JwtOrApiKeyGuard),
    );
