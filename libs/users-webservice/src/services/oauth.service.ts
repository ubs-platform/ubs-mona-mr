import { Inject, Injectable } from '@nestjs/common';
import {
    OAUTH_LOGIN_SESSION_REPOSITORY,
    USER_OAUTH_LINK_REPOSITORY,
    USER_REPOSITORY,
} from '@ubs-platform/users-repository';
import type {
    IOAuthLoginSessionModel,
    IOAuthLoginSessionRepository,
    IUserModel,
    IUserOAuthLinkRepository,
    IUserRepository,
} from '@ubs-platform/users-repository';
import {
    ErrorInformations,
    OAuthCompleteRegistrationDTO,
    OAuthLinkDTO,
    OAuthLoginResultDTO,
    OAuthPrefillDTO,
    isUsernameAllowed,
    withoutMailProvider,
    UBSUsersErrorConsts,
} from '@ubs-platform/users-common';
import { OAuthProviderRegistry } from '../oauth/oauth-provider-registry';
import { OAuthIdentity } from '../oauth/oauth-provider';
import { CryptoOp } from '../util/crypto-op';
import { AuthService } from './auth.service';
import { UserService } from './user.service';

const SESSION_TTL_MS = 15 * 60 * 1000;
const MAX_LINK_ATTEMPTS = 5;

/**
 * Sign-in with external identity providers.
 *
 * - A linked provider account logs in directly.
 * - An unknown verified e-mail starts a registration session; the user picks
 *   a username and password, and the account is created active (the provider
 *   already verified the e-mail).
 * - A verified e-mail that a local user already owns starts a link session;
 *   the user must confirm with their password before the link is made.
 */
@Injectable()
export class OAuthService {
    constructor(
        @Inject(USER_REPOSITORY) private users: IUserRepository,
        @Inject(USER_OAUTH_LINK_REPOSITORY)
        private links: IUserOAuthLinkRepository,
        @Inject(OAUTH_LOGIN_SESSION_REPOSITORY)
        private sessions: IOAuthLoginSessionRepository,
        private providers: OAuthProviderRegistry,
        private userService: UserService,
        private authService: AuthService,
    ) {}

    listProviders() {
        return this.providers.list().map((p) => p.publicInfo());
    }

    async login(
        providerName: string,
        credential: string,
    ): Promise<OAuthLoginResultDTO> {
        const identity = await this.verify(providerName, credential);

        const link = await this.links.findByProviderSubject(
            identity.provider,
            identity.subject,
        );
        if (link) {
            const user = await this.users.findById(link.userId);
            if (user) {
                this.assertCanLogin(user);
                link.lastLoginAt = new Date();
                await this.links.save(link);
                return await this.loggedIn(identity.provider, user._id);
            }
            // The user was deleted; drop the orphaned link and continue.
            await this.links.deleteById(link._id);
        }

        if (!identity.email || !identity.emailVerified) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.OAUTH_EMAIL_NOT_VERIFIED,
                'The provider did not return a verified e-mail address.',
            );
        }

        const existing = await this.users.findOneByEmail(identity.email);
        const session = await this.sessions.create({
            provider: identity.provider,
            subject: identity.subject,
            email: identity.email,
            name: identity.name,
            surname: identity.surname,
            picture: identity.picture,
            existingUserId: existing?._id?.toString(),
            expireAfter: new Date(Date.now() + SESSION_TTL_MS),
        });
        return this.pending(session);
    }

    /** Lets the frontend restore a pending step, for example after a reload. */
    async getSession(key: string): Promise<OAuthLoginResultDTO> {
        return this.pending(await this.findSession(key));
    }

    async completeRegistration(
        key: string,
        dto: OAuthCompleteRegistrationDTO,
    ): Promise<OAuthLoginResultDTO> {
        const session = await this.findSession(key);
        if (session.existingUserId) {
            throw this.sessionNotFound();
        }
        const username = dto?.username?.trim();
        if (
            !username ||
            /\s/.test(username) ||
            !dto.password ||
            !dto.name?.trim() ||
            !dto.surname?.trim()
        ) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.EMPTY_DATA,
                'Username, password, name and surname are required; the username cannot contain spaces.',
            );
        }

        if (!isUsernameAllowed(username)) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.INVALID_USERNAME,
                'A username cannot look like an e-mail address.',
            );
        }

        // Rejects a username or e-mail taken since the session started.
        const user = await this.userService.saveNewUser({
            username,
            password: dto.password,
            primaryEmail: session.email,
            name: dto.name.trim(),
            surname: dto.surname.trim(),
            localeCode: dto.localeCode ?? '',
            active: true,
            roles: [],
        });
        await this.createLink(user.id, session);
        await this.sessions.deleteById(session._id);
        return await this.loggedIn(session.provider, user.id);
    }

    async linkWithPassword(
        key: string,
        password: string,
    ): Promise<OAuthLoginResultDTO> {
        // Count the attempt before checking the password so parallel requests
        // cannot exceed the limit.
        const session = await this.sessions.incrementLinkAttempt(
            key,
            new Date(),
        );
        if (!session) {
            throw this.sessionNotFound();
        }
        if (session.linkAttempts > MAX_LINK_ATTEMPTS) {
            await this.sessions.deleteById(session._id);
            throw new ErrorInformations(
                UBSUsersErrorConsts.OAUTH_TOO_MANY_ATTEMPTS,
                'Too many wrong passwords; sign in with the provider again.',
            );
        }

        const user = await this.users.findById(session.existingUserId);
        const passwordMatches =
            !!user?.passwordEncyripted &&
            !!password &&
            (await CryptoOp.checkPassword(password, user.passwordEncyripted));
        if (!user || !passwordMatches) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.AUTHENTICATION_FAIL,
                'Password does not match',
            );
        }
        this.assertCanLogin(user);

        await this.createLink(user._id, session);
        await this.sessions.deleteById(session._id);
        return await this.loggedIn(session.provider, user._id);
    }

    async listLinks(userId: string): Promise<OAuthLinkDTO[]> {
        const links = await this.links.listForUser(String(userId));
        return links.map((l) => ({
            id: l._id.toString(),
            provider: l.provider,
            email: l.email,
            linkedAt: l.linkedAt,
            lastLoginAt: l.lastLoginAt,
        }));
    }

    /** Links a provider account to an already signed-in user. */
    async linkToUser(
        userId: string,
        providerName: string,
        credential: string,
    ): Promise<OAuthLinkDTO[]> {
        const identity = await this.verify(providerName, credential);
        const existing = await this.links.findByProviderSubject(
            identity.provider,
            identity.subject,
        );
        if (existing) {
            if (existing.userId !== String(userId)) {
                throw new ErrorInformations(
                    UBSUsersErrorConsts.OAUTH_ALREADY_LINKED,
                    'This provider account is linked to another user.',
                );
            }
        } else {
            await this.createLink(userId, identity);
        }
        return this.listLinks(userId);
    }

    async unlink(userId: string, linkId: string): Promise<OAuthLinkDTO[]> {
        const link = await this.links.findForUser(linkId, String(userId));
        if (!link) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.OAUTH_LINK_NOTFOUND,
                'Link not found.',
            );
        }
        const user = await this.users.findById(userId);
        const otherLinks = await this.links.countForUserExcept(
            String(userId),
            link._id,
        );
        if (!user?.passwordEncyripted && otherLinks === 0) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.OAUTH_LAST_LOGIN_METHOD,
                'Set a password before removing your only sign-in method.',
            );
        }
        await this.links.deleteById(link._id);
        return this.listLinks(userId);
    }

    private async verify(
        providerName: string,
        credential: string,
    ): Promise<OAuthIdentity> {
        const provider = this.providers.find(providerName);
        if (!provider) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.OAUTH_PROVIDER_NOTFOUND,
                'OAuth provider is not available.',
            );
        }
        if (!credential) {
            throw this.invalidCredential();
        }
        try {
            return await provider.verify({ credential });
        } catch (error) {
            console.warn(`OAuth ${providerName} verification failed`, error);
            throw this.invalidCredential();
        }
    }

    private async findSession(key: string) {
        const session = await this.sessions.findActive(key, new Date());
        if (!session) {
            throw this.sessionNotFound();
        }
        return session;
    }

    private async createLink(
        userId: any,
        identity: Pick<OAuthIdentity, 'provider' | 'subject' | 'email'>,
    ) {
        await this.links.create({
            userId: String(userId),
            provider: identity.provider,
            subject: identity.subject,
            email: identity.email,
            linkedAt: new Date(),
            lastLoginAt: new Date(),
        });
    }

    private assertCanLogin(user: IUserModel) {
        if (!user.active || user.suspended) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.USER_INACTIVE,
                'User is not active or is suspended.',
            );
        }
    }

    private async loggedIn(
        provider: string,
        userId: any,
    ): Promise<OAuthLoginResultDTO> {
        return {
            status: 'LOGGED_IN',
            provider,
            token: (await this.authService.issueToken(userId)).token,
        };
    }

    private async pending(
        session: IOAuthLoginSessionModel,
    ): Promise<OAuthLoginResultDTO> {
        const prefill: OAuthPrefillDTO = {
            email: session.email,
            name: session.name,
            surname: session.surname,
            picture: session.picture,
        };
        if (!session.existingUserId) {
            prefill.usernameSuggestion = await this.suggestUsername(
                session.email,
            );
        }
        return {
            status: session.existingUserId
                ? 'LINK_REQUIRED'
                : 'REGISTER_REQUIRED',
            provider: session.provider,
            sessionKey: session._id,
            prefill,
        };
    }

    /**
     * Matches the frontend registration rules: starts with a letter, only
     * letters, digits, `.` and `_`, at most 15 characters.
     */
    private async suggestUsername(email: string): Promise<string> {
        const cleaned = email
            .split('@')[0]
            .toLowerCase()
            .replace(/[^a-z0-9._]/g, '')
            .replace(/^[^a-z]+/, '');
        // Leaves room for a four-digit suffix.
        const base = withoutMailProvider(cleaned.slice(0, 11)) || 'user';
        let candidate = base;
        for (let i = 0; i < 10; i++) {
            if (!(await this.users.existsByUsername(candidate))) {
                return candidate;
            }
            candidate = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
        }
        return candidate;
    }

    private sessionNotFound() {
        return new ErrorInformations(
            UBSUsersErrorConsts.OAUTH_SESSION_NOTFOUND,
            'Sign-in session expired; sign in with the provider again.',
        );
    }

    private invalidCredential() {
        return new ErrorInformations(
            UBSUsersErrorConsts.OAUTH_INVALID_CREDENTIAL,
            'The provider credential could not be verified.',
        );
    }
}
