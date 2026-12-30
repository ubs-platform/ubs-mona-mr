import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { CacheManagerModule } from '@ubs-platform/cache-manager';
import { BackendJwtUtilsExportModule } from '@ubs-platform/users-microservice-helper';
import { MICROSERVICE_CLIENT, MicroservicesCommonModule, MicroserviceSetupUtil } from '@ubs-platform/microservice-setup-util';
import { selectEntityModule } from '@ubs-platform/crud-base-typeorm';
import { OwnershipEntityMongoModule, UsersEntityMongoModule } from '@ubs-platform/users-entity-mongo';
import { UsersEntitySqlModule } from '@ubs-platform/users-entity-sql';
import { UserController } from './web/user.controller';
import { AuthController } from './web/auth.controller';
import { UserAdminController } from './web/user-admin.controller';
import { ResetPasswordController } from './web/password-reset.controller';
import { EntityOwnershipController } from './web/entity-ownership.controller';
import { UserMicroserviceController } from './web/user-microservice.controller';
import { UserRegisterController } from './web/user-registration.controller';
import { EntityOwnershipGroupMicroserviceController } from './web/entity-ownership-group-microservice.controller';
import { EntityOwnershipGroupController } from './web/entity-ownership-group.controller';
import { EntityOwnershipGroupMemberController } from './web/entity-ownership-group-member.controller';
import { UserService } from './services/user.service';
import { UserCommonService } from './services/user-common.service';
import { UserRegisterService } from './services/user-register.service';
import { AuthService } from './services/auth.service';
import { EmailChangeRequestService } from './services/email-change-request.service';
import { PasswordResetService } from './services/password-reset.service';
import { EmailService } from './services/email.service';
import { EntityOwnershipService } from './services/entity-ownership.service';
import { EntityOwnershipGroupService } from './services/entity-ownership-group.service';
import { JwtAuthLocalGuard } from './guard/jwt-local.guard';
import { JwtLocalStrategy } from './strategies/jwt-local-strategy';
import { EntityOwnershipMapper } from './mapper/entity-ownership.mapper';
import { EntityOwnershipGroupMapper } from './mapper/entity-ownership-group.mapper';
import { EogAssertions } from './util/eog-assertions';
import { ServiceAccountAdminController } from './web/service-account-admin.controller';
import { ServiceAccountService } from './services/service-account.service';
import { OAuthController } from './web/oauth.controller';
import { OAuthService } from './services/oauth.service';
import { OAuthProviderRegistry } from './oauth/oauth-provider-registry';

@Module({
  imports: [
    ...selectEntityModule({
      mongo: () => [UsersEntityMongoModule],
      sql: () => [UsersEntitySqlModule.register(), OwnershipEntityMongoModule],
    }),
    CacheManagerModule,
    ...BackendJwtUtilsExportModule,
    MicroservicesCommonModule
    // ClientsModule.register([MicroserviceSetupUtil.setupClient('', MICROSERVICE_CLIENT)]),
  ],
  controllers: [
    UserController,
    AuthController,
    OAuthController,
    UserAdminController,
    ServiceAccountAdminController,
    ResetPasswordController,
    EntityOwnershipController,
    UserMicroserviceController,
    UserRegisterController,
    EntityOwnershipGroupMicroserviceController,
    EntityOwnershipGroupController,
    EntityOwnershipGroupMemberController,
  ],
  providers: [
    UserService,
    UserCommonService,
    UserRegisterService,
    AuthService,
    EmailChangeRequestService,
    JwtAuthLocalGuard,
    JwtLocalStrategy,
    PasswordResetService,
    EmailService,
    EntityOwnershipService,
    EntityOwnershipMapper,
    EntityOwnershipGroupService,
    EntityOwnershipGroupMapper,
    EogAssertions,
    OAuthService,
    ServiceAccountService,
    OAuthProviderRegistry,
  ],
  exports: [UserService, UserCommonService, AuthService, EntityOwnershipService, EntityOwnershipGroupService],
})
export class UsersWebserviceModule {}
