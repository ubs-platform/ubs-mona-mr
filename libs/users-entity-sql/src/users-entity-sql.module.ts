import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
    API_KEY_REPOSITORY,
    ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY,
    ENTITY_OWNERSHIP_GROUP_REPOSITORY,
    ENTITY_OWNERSHIP_REPOSITORY,
    EMAIL_CHANGE_REQUEST_REPOSITORY,
    OAUTH_LOGIN_SESSION_REPOSITORY,
    PW_RESET_REQUEST_REPOSITORY,
    USER_CANDIDATE_REPOSITORY,
    USER_OAUTH_LINK_REPOSITORY,
    USER_REPOSITORY,
} from '@ubs-platform/users-repository';
import { ApiKeyEntity } from './api-key.entity';
import { SqlApiKeyRepository } from './api-key.repository.sql';
import { OAuthLoginSessionEntity, UserOAuthLinkEntity } from './oauth.entities';
import {
    SqlOAuthLoginSessionRepository,
    SqlUserOAuthLinkRepository,
} from './oauth.repositories.sql';
import {
    EntityOwnershipEntity,
    EntityOwnershipGroupEntity,
    EntityOwnershipGroupInvitationEntity,
    EntityOwnershipGroupMemberEntity,
    EntityOwnershipUserEntity,
} from './ownership.entities';
import {
    SqlEntityOwnershipGroupInvitationRepository,
    SqlEntityOwnershipGroupRepository,
} from './ownership-group.repository.sql';
import { SqlEntityOwnershipRepository } from './ownership.repository.sql';
import {
    EmailChangeRequestEntity,
    PwResetRequestEntity,
} from './request.entities';
import {
    SqlEmailChangeRequestRepository,
    SqlPwResetRequestRepository,
} from './request.repositories.sql';
import { SqlUserCandidateRepository } from './user-candidate.repository.sql';
import { UserCandidateEntity, UserEntity } from './user.entity';
import { SqlUserRepository } from './user.repository.sql';

export const USERS_SQL_ENTITIES = [
    UserEntity,
    UserCandidateEntity,
    EmailChangeRequestEntity,
    PwResetRequestEntity,
    UserOAuthLinkEntity,
    OAuthLoginSessionEntity,
    ApiKeyEntity,
    EntityOwnershipEntity,
    EntityOwnershipUserEntity,
    EntityOwnershipGroupEntity,
    EntityOwnershipGroupMemberEntity,
    EntityOwnershipGroupInvitationEntity,
];

const REPOSITORIES = [
    { provide: USER_REPOSITORY, useClass: SqlUserRepository },
    {
        provide: USER_CANDIDATE_REPOSITORY,
        useClass: SqlUserCandidateRepository,
    },
    {
        provide: EMAIL_CHANGE_REQUEST_REPOSITORY,
        useClass: SqlEmailChangeRequestRepository,
    },
    {
        provide: PW_RESET_REQUEST_REPOSITORY,
        useClass: SqlPwResetRequestRepository,
    },
    {
        provide: USER_OAUTH_LINK_REPOSITORY,
        useClass: SqlUserOAuthLinkRepository,
    },
    {
        provide: OAUTH_LOGIN_SESSION_REPOSITORY,
        useClass: SqlOAuthLoginSessionRepository,
    },
    { provide: API_KEY_REPOSITORY, useClass: SqlApiKeyRepository },
    {
        provide: ENTITY_OWNERSHIP_REPOSITORY,
        useClass: SqlEntityOwnershipRepository,
    },
    {
        provide: ENTITY_OWNERSHIP_GROUP_REPOSITORY,
        useClass: SqlEntityOwnershipGroupRepository,
    },
    {
        provide: ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY,
        useClass: SqlEntityOwnershipGroupInvitationRepository,
    },
];

/** See `FeedbackEntitySqlModule` for why this is not a static module. */
@Module({})
export class UsersEntitySqlModule {
    static register(): DynamicModule {
        return {
            module: UsersEntitySqlModule,
            imports: [TypeOrmModule.forFeature(USERS_SQL_ENTITIES)],
            providers: REPOSITORIES,
            exports: REPOSITORIES.map((r) => r.provide),
        };
    }
}
