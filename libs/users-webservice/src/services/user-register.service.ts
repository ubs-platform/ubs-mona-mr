import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { EmailService } from './email.service';
import { USER_CANDIDATE_REPOSITORY } from '@ubs-platform/users-repository';
import type {
    IUserCandidateModel,
    IUserCandidateRepository,
} from '@ubs-platform/users-repository';
import {
    ErrorInformations,
    UBSUsersErrorConsts,
    UserRegisterDTO,
} from '@ubs-platform/users-common';
import { UserMapper } from '../mapper/user.mapper';
import { randomUUID } from 'crypto';
import { UserCommonService } from './user-common.service';
import { UserService } from './user.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class UserRegisterService {
    constructor(
        @Inject(USER_CANDIDATE_REPOSITORY)
        private candidates: IUserCandidateRepository,
        private userService: UserService,
        private emailService: EmailService,
        private userCommon: UserCommonService,
    ) {}

    @Cron('* */5 * * * *')
    async handleCron() {
        await this.candidates.deleteExpired(new Date());
    }

    async sendRegisteredEmail(
        u: IUserCandidateModel,
        key: string,
        origin = '',
    ) {
        const link =
            origin +
            process.env['U_USERS_REGISTERED_USER_VALIDATING_URL']?.replace(
                ':key',
                key,
            );
        this.emailService.sendEmail(
            u,
            'ubs-user-registered-short',
            'ubs-user-registered',
            {
                link,
            },
            u.expireDate ?? undefined,
        );
    }

    async enableUser(activationKey: string) {
        if (activationKey) {
            const u = await this.candidates.findByActivationKey(activationKey);
            if (u) {
                await this.userService.saveNewUser(
                    {
                        active: true,
                        localeCode: u.localeCode,
                        name: u.name,
                        surname: u.surname,
                        username: u.username,
                        password: u.passwordEncyripted,
                        primaryEmail: u.primaryEmail,
                        roles: [],
                    },
                    false,
                );
                await this.candidates.deleteById(u._id);
                //todo: userCandiate to user
                // u.active = true;
                // u.activationKey = '';
                // u.save();
            } else {
                throw new NotFoundException();
            }
        }
    }

    async renewOrCheckOld(id?: string) {
        let a = id ? await this.candidates.findById(id) : null;
        if (!a) {
            a = this.candidates.newModel();
        }

        this.setExpireDate(a, 0, 2);

        a = await this.candidates.save(a);
        return await UserMapper.toCandiateDto(a);
    }

    async register(uregister: UserRegisterDTO, origin: string) {
        await this.assertUserInfoValid(uregister);

        const a = await this.candidates.findById(uregister.registerId);
        if (a) {
            await UserMapper.transferToCandiateEntity(a, uregister);

            a.activationKey = randomUUID();
            this.setExpireDate(a, 0, 7);
            await this.candidates.save(a);
            await this.sendRegisteredEmail(a, a.activationKey, origin);

            return UserMapper.toCandiateDto(a);
        } else {
            throw new NotFoundException('user-candiate', uregister.registerId);
        }
    }

    private setExpireDate(
        a: IUserCandidateModel,
        plusDays: number,
        plusHours: number,
    ) {
        const date = new Date();
        date.setHours(date.getHours() + plusHours);
        date.setDate(date.getDate() + plusDays);
        a.expireDate = date;
    }

    async assertUserInfoValid(uregister: UserRegisterDTO) {
        if (uregister.registerId == null) {
            throw new BadRequestException(
                'user-candiate',
                'registration id is required',
            );
        }
        if (!uregister.password) {
            throw new ErrorInformations(
                'user-candiate',
                'password-is-missing.',
            );
        }

        await this.userCommon.assertUserInfoValid(uregister);
        this.userCommon.assertUsernameAllowed(uregister.username);

        const username = UserMapper.lowerCased(uregister.username)!;
        const us = await this.candidates.findConflicting(
            username,
            UserMapper.lowerCased(uregister.primaryEmail)!,
            uregister.registerId,
        );
        if (us.length) {
            if (us[0].username == username) {
                throw new ErrorInformations(
                    UBSUsersErrorConsts.EXIST_USERNAME,
                    'User with that login is exist.',
                );
            } else {
                throw new ErrorInformations(
                    UBSUsersErrorConsts.EXIST_PRIMARY_MAIL,
                    'User with that primary mail is exist.',
                );
            }
        }
    }
}
