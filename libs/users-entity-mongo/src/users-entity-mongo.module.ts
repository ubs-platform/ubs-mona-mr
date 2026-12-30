import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './user.model';
import { UserCandiate, UserCandiateSchema } from './user-candiate.model';
import { EmailChangeRequest, EmailChangeRequestSchema } from './email-change-request.schema';
import { PwResetRequest, PwResetRequestSchema } from './pw-reset-request.schema';
import { EntityOwnership, EntityOwnershipSchema } from './entity-ownership.schema';
import { EntityOwnershipGroup, EntityOwnershipGroupSchema } from './entity-ownership-group.schema';
import { EntityOwnershipGroupInvitation, EntityOwnershipGroupInvitationSchema } from './entity-ownership-group-invitation.schema';
import { UserOAuthLink, UserOAuthLinkSchema } from './user-oauth-link.schema';
import { OAuthLoginSession, OAuthLoginSessionSchema } from './oauth-login-session.schema';
import { ApiKey, ApiKeySchema } from './api-key.schema';
import { MongoApiKeyRepository } from './api-key.repository.mongo';
import {
  API_KEY_REPOSITORY,
  EMAIL_CHANGE_REQUEST_REPOSITORY,
  OAUTH_LOGIN_SESSION_REPOSITORY,
  PW_RESET_REQUEST_REPOSITORY,
  USER_OAUTH_LINK_REPOSITORY,
  USER_CANDIDATE_REPOSITORY,
  USER_REPOSITORY,
  ENTITY_OWNERSHIP_REPOSITORY,
  ENTITY_OWNERSHIP_GROUP_REPOSITORY,
  ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY,
} from '@ubs-platform/users-repository';
import { MongoEntityOwnershipRepository } from './entity-ownership.repository.mongo';
import {
  MongoEntityOwnershipGroupInvitationRepository,
  MongoEntityOwnershipGroupRepository,
} from './entity-ownership-group.repository.mongo';
import { MongoUserRepository } from './user.repository.mongo';
import { MongoUserCandidateRepository } from './user-candidate.repository.mongo';
import { MongoEmailChangeRequestRepository } from './email-change-request.repository.mongo';
import { MongoPwResetRequestRepository } from './pw-reset-request.repository.mongo';
import {
  MongoOAuthLoginSessionRepository,
  MongoUserOAuthLinkRepository,
} from './oauth.repository.mongo';

const REPOSITORIES = [
  { provide: API_KEY_REPOSITORY, useClass: MongoApiKeyRepository },
  { provide: USER_REPOSITORY, useClass: MongoUserRepository },
  { provide: USER_CANDIDATE_REPOSITORY, useClass: MongoUserCandidateRepository },
  { provide: EMAIL_CHANGE_REQUEST_REPOSITORY, useClass: MongoEmailChangeRequestRepository },
  { provide: PW_RESET_REQUEST_REPOSITORY, useClass: MongoPwResetRequestRepository },
  { provide: USER_OAUTH_LINK_REPOSITORY, useClass: MongoUserOAuthLinkRepository },
  { provide: OAUTH_LOGIN_SESSION_REPOSITORY, useClass: MongoOAuthLoginSessionRepository },
];

const OWNERSHIP_REPOSITORIES = [
  { provide: ENTITY_OWNERSHIP_REPOSITORY, useClass: MongoEntityOwnershipRepository },
  { provide: ENTITY_OWNERSHIP_GROUP_REPOSITORY, useClass: MongoEntityOwnershipGroupRepository },
  {
    provide: ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY,
    useClass: MongoEntityOwnershipGroupInvitationRepository,
  },
];

/**
 * Ownerships and groups only. Used beside the SQL users until they have an SQL
 * implementation too.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EntityOwnership.name, schema: EntityOwnershipSchema },
      { name: EntityOwnershipGroup.name, schema: EntityOwnershipGroupSchema },
      { name: EntityOwnershipGroupInvitation.name, schema: EntityOwnershipGroupInvitationSchema },
    ]),
  ],
  providers: OWNERSHIP_REPOSITORIES,
  exports: OWNERSHIP_REPOSITORIES.map((r) => r.provide),
})
export class OwnershipEntityMongoModule {}

@Module({
  imports: [
    OwnershipEntityMongoModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserCandiate.name, schema: UserCandiateSchema },
      { name: EmailChangeRequest.name, schema: EmailChangeRequestSchema },
      { name: PwResetRequest.name, schema: PwResetRequestSchema },
      { name: UserOAuthLink.name, schema: UserOAuthLinkSchema },
      { name: ApiKey.name, schema: ApiKeySchema },
      { name: OAuthLoginSession.name, schema: OAuthLoginSessionSchema },
    ]),
  ],
  providers: REPOSITORIES,
  exports: [OwnershipEntityMongoModule, ...REPOSITORIES.map((r) => r.provide)],
})
export class UsersEntityMongoModule {}
