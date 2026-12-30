import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { USER_REPOSITORY } from '@ubs-platform/users-repository';
import type {
    IUserModel,
    IUserRepository,
} from '@ubs-platform/users-repository';
// const Cyripto = require("crypto-promise")
import { UserMapper } from '../mapper/user.mapper';
import { CryptoOp } from '../util/crypto-op';
import {
    UserGeneralInfoDTO,
    PasswordChangeDto,
    UserCreateDTO,
    UserDTO,
    UserAuth,
    UserFullDto,
    UserAuthBackendDTO,
} from '@ubs-platform/users-common';
import { ClientKafka } from '@nestjs/microservices';
import { EmailService } from './email.service';
import { UserCommonService } from './user-common.service';
import { UserKafkaEvents } from '@ubs-platform/users-consts';
import { isUsernameAllowed, UBSUsersErrorConsts, UserAdminSearch } from '@ubs-platform/users-common';
import { MICROSERVICE_CLIENT } from '@ubs-platform/microservice-setup-util';
import { CacheManagerService } from '@ubs-platform/cache-manager';

/**
 * Cache key of the `user-by-id` lookup that every service's JWT strategy goes
 * through. Anything that changes whether a user's tokens are accepted must
 * invalidate it, because `ON_GET` caching keeps an actively used entry alive.
 */
export const userAuthCacheKey = (id: any) =>
    `usermsctrl findUserAuthFromId ${id}`;

@Injectable()
export class UserService {
    private static initInProgress = false;
    private static initCompleted = false;

    constructor(
        @Inject(USER_REPOSITORY) private users: IUserRepository,
        @Inject(MICROSERVICE_CLIENT) private client: ClientKafka,
        private emailService: EmailService,
        private userCommonService: UserCommonService,
        private cacheman: CacheManagerService,
    ) {
        void this.initOperationOncePerProcess();
    }

    private async initOperationOncePerProcess() {
        if (UserService.initCompleted || UserService.initInProgress) {
            return;
        }

        UserService.initInProgress = true;
        try {
            await this.initOperation();
            UserService.initCompleted = true;
        } finally {
            UserService.initInProgress = false;
        }
    }

    async fetchAllUsers() {
        return (await this.users.findAll()).map((a) =>
            UserMapper.toAuthBackendDto(a),
        );
    }

    async fetchAllUsersPaginated(uas: UserAdminSearch) {
        return (
            await this.users.findPage(uas.page, uas.size)
        ).mapAsync(async (a) => UserMapper.toAuthBackendDto(a));
    }

    async fetchUserGeneralInformation(user: UserGeneralInfoDTO) {
        const userExist = await this.users.findById(user.id);
        if (userExist) {
            return UserMapper.toGeneralDto(userExist);
        } else {
            throw 'not.found';
        }
    }

    async changePasswordLogged(id: string, pwChange: PasswordChangeDto) {
        const u = await this.users.findById(id);

        if (u) {
            if (
                !(await CryptoOp.checkPassword(
                    pwChange.currentPassword,
                    u.passwordEncyripted,
                ))
            ) {
                throw 'password-does-not-match';
            } else {
                u.passwordEncyripted = await CryptoOp.encryptPassword(
                    pwChange.newPassword,
                );
                await this.users.save(u);
                if (pwChange.logoutOtherSessions) {
                    await this.revokeSessions(id);
                }
                await this.sendPasswordChangedMail(u);
                return UserMapper.toAuthDto(u);
            }
        } else {
            throw 'not-found';
        }
    }

    async changePasswordForgor(id: string, newPassword: string) {
        const u = await this.users.findById(id);

        if (u) {
            u.passwordEncyripted = await CryptoOp.encryptPassword(newPassword);
            await this.users.save(u);
            // A reset usually means lost access or a compromise: always revoke.
            await this.revokeSessions(id);
            await this.sendPasswordChangedMail(u);
            return UserMapper.toAuthDto(u);
        } else {
            throw 'not-found';
        }
    }

    /**
     * Invalidates every token issued to the user so far and returns the new
     * session generation, for issuing a replacement token when needed.
     */
    async revokeSessions(id: any): Promise<number> {
        const tokenVersion = await this.users.incrementTokenVersion(id);
        this.invalidateAuthCache(id);
        if (tokenVersion == null) {
            throw new NotFoundException();
        }
        return tokenVersion;
    }

    /** Current session generation, embedded into newly issued tokens. */
    async findTokenVersion(id: any): Promise<number> {
        return (await this.users.findTokenVersion(id)) ?? 0;
    }

    invalidateAuthCache(id: any) {
        this.cacheman.invalidateStr(userAuthCacheKey(id));
    }

    async sendPasswordChangedMail(u: IUserModel) {
        this.sendEmail(u, 'ubs-pwreset-changed-short', 'ubs-pwreset-changed');
    }

    async sendEmail(
        u: IUserModel,
        subject: string,
        templateName: string,
        specialVariables: { [key: string]: any } = {},
    ) {
        this.emailService.sendEmail(u, subject, templateName, specialVariables);
    }

    async saveNewUser(
        user: UserCreateDTO & { id?: string },
        encryptPassword = true,
    ) {
        await this.userCommonService.assertUserInfoValid(user);
        const u = this.users.newModel();
        await UserMapper.createFrom(u, user, encryptPassword);
        await this.users.save(u);

        return UserMapper.toAuthDto(u);
    }

    async changeEmail(userId: any, newEmail: string) {
        const user = await this.users.findById(userId);
        if (user) {
            user.primaryEmail = UserMapper.lowerCased(newEmail)!;
            await this.users.save(user);
            return UserMapper.toAuthDto(user);
        }
    }

    async findUserByLogin(userLogin: UserAuth): Promise<UserDTO | null> {
        let realUser: UserDTO | null = null;
        // const userUname = await this.userCommonService.findByUsername(
        //     userLogin.login,
        // );
        // if (userUname.length) {
        //     realUser = userUname[0];
        // } else {

        // }
        const userEmail = await this.userCommonService.findByUsernameOrEmail(
            userLogin.login,
            userLogin.login,
        );
        if (userEmail.length) {
            realUser = userEmail[0];
        }
        return realUser;
    }

    async findByEmailExcludeUserId(
        primaryEmail: string,
        userIdExclude: any,
    ): Promise<IUserModel[]> {
        return this.users.findByEmailExcludingId(
            UserMapper.lowerCased(primaryEmail)!,
            userIdExclude,
        );
    }

    public async findUserWithPassword(username: UserAuth): Promise<UserDTO> {
        const us = await this.users.findOneByLogin(username.login);

        if (us) {
            if (
                await CryptoOp.checkPassword(
                    username.password,
                    us.passwordEncyripted,
                )
            ) {
                return UserMapper.toAuthDto(us);
            } else {
                throw new NotFoundException();
            }
        } else {
            throw new NotFoundException();
        }
    }

    async removeRole(userId: string, role: string): Promise<void> {
        const u = await this.users.findById(userId);
        if (u) {
            const roleIndex = u.roles.indexOf(role);
            if (roleIndex > -1) {
                u.roles.splice(roleIndex, 1);
                await this.users.save(u);
            }
        }
    }

    async insertRole(userId: string, role: string): Promise<void> {
        const u = await this.users.findById(userId);
        if (u) {
            if (!u.roles.includes(role)) {
                u.roles.push(role);
                await this.users.save(u);
            }
        }
    }

    async hasUserRoleAtLeastOneOrAdmin(
        userId: string,
        role: string,
    ): Promise<boolean> {
        return this.users.hasRoleOrAdmin(userId, role);
    }

    async findFullInfo(id: any): Promise<UserFullDto> {
        return UserMapper.toFullDto((await this.users.findById(id))!);
    }

    async findUserAuth(id: any): Promise<UserDTO> {
        return UserMapper.toAuthDto(await this.findByIdRaw(id));
    }

    private async findByIdRaw(id: any) {
        return (await this.users.findById(id))!;
    }

    async findUserAuthBackend(id: any): Promise<UserAuthBackendDTO | null> {
        const u = await this.users.findById(id);
        if (u && u.active && !u.suspended) {
            return UserMapper.toAuthBackendDto(u);
        } else {
            return null;
        }
    }

    private assertUsernameAllowed(username: string) {
        if (!isUsernameAllowed(username)) {
            throw new BadRequestException(UBSUsersErrorConsts.INVALID_USERNAME);
        }
    }

    async addUserFullInformation(data: UserFullDto) {
        this.assertUsernameAllowed(data.username);
        if (
            (
                await this.userCommonService.findByUsernameOrEmail(
                    UserMapper.lowerCased(data.username)!,
                    UserMapper.lowerCased(data.primaryEmail)!,
                )
            ).length
        ) {
            throw 'email-is-using-already';
        }
        // if (user.roles.includes('ADMIN')) {
        //   data.roles = ['ADMIN'];
        //   data.active = true;
        //   data.suspended = false;
        // }
        const user = this.users.newModel();
        await UserMapper.userFullFromUser(user, data);
        await this.users.save(user);
        UserMapper.toAuthDto(user);
    }

    async findById(id: any) {
        return UserMapper.toFullDto(await this.findByIdRaw(id));
    }

    async editUserFullInformation(data: UserFullDto) {
        if (
            (await this.findByEmailExcludeUserId(data.primaryEmail, data._id))
                .length
        ) {
            throw 'email-is-using-already';
        }
        const user = await this.users.findById(data._id);
        if (user) {
            if (user.kind === 'SERVICE') {
                // Must not get a password or roles; see ServiceAccountService.
                throw new BadRequestException('service-account-not-editable');
            }
            if (UserMapper.lowerCased(data.username) !== user.username) {
                this.assertUsernameAllowed(data.username);
            }
            const revoke =
                (!user.suspended && !!data.suspended) || !!data.password;
            await UserMapper.userFullFromUser(user, data);
            await this.users.save(user);
            if (revoke) {
                await this.revokeSessions(user._id);
            } else {
                // Roles or the active flag may have changed.
                this.invalidateAuthCache(user._id);
            }
            UserMapper.toAuthDto(user);
        } else {
            throw 'not.found';
        }
    }

    async editUserGeneralInformation(data: UserGeneralInfoDTO, id: any) {
        const user = await this.users.findById(id);
        if (user) {
            UserMapper.userFromGeneralInfo(user, data);

            await this.saveUserWithEditEvent(user);
        } else {
            throw 'not.found';
        }
    }

    private async saveUserWithEditEvent(user: IUserModel) {
        await this.users.save(user);
        const uDto = UserMapper.toAuthDto(user);
        this.client.emit(UserKafkaEvents.USER_EDITED, uDto);
        return uDto;
    }

    async deleteUser(id: any) {
        const user = await this.users.findById(id);
        if (user) {
            // UserMapper.userFromGeneralInfo(user, data);
            await this.users.deleteById(user._id);
            return UserMapper.toGeneralDto(user);
            // UserMapper.toAuthDto(user);
        } else {
            return null;
        }
    }

    async initOperation() {

        const count = await this.users.count();
        if (count == 0) {
            const user = {
                username: process.env['UBS_USERS_INITIAL_USERNAME'] || 'admin',
                password: process.env['UBS_USERS_INITIAL_PW'] || 'admin',
                primaryEmail:
                    process.env['UBS_USERS_INITIAL_EMAIL'] || 'main@localhost',
                name: process.env['UBS_USERS_INITIAL_NAME'] || 'Admin',
                surname:
                    process.env['UBS_USERS_INITIAL_SURNAME'] || 'Tetakent',
                active: true,
                roles: ['ADMIN'],
            } as UserCreateDTO;
            await this.saveNewUser(user);
            // Never log the password: it may come from UBS_USERS_INITIAL_PW.
            console.warn(
                `Initial admin user "${user.username}" <${user.primaryEmail}> has been added.`,
                process.env['UBS_USERS_INITIAL_PW']
                    ? 'Its password is the value of UBS_USERS_INITIAL_PW.'
                    : 'Its password is the default one: change it before production.',
            );
            // }
        }
    }
}
