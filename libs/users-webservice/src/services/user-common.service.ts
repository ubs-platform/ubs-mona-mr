import { Inject, Injectable } from '@nestjs/common';
import {
    UserDTO,
    UserCreateDTO,
    UserRegisterDTO,
    ErrorInformations,
    UBSUsersErrorConsts,
    isUsernameAllowed,
} from '@ubs-platform/users-common';
import { USER_REPOSITORY } from '@ubs-platform/users-repository';
import type { IUserRepository } from '@ubs-platform/users-repository';
import { UserMapper } from '../mapper/user.mapper';
@Injectable()
export class UserCommonService {
    constructor(@Inject(USER_REPOSITORY) private users: IUserRepository) {}

    async findByUsernameOrEmail(
        username: string,
        email: string,
    ): Promise<UserDTO[]> {
        const us = await this.users.findByUsernameOrEmail(username, email);
        return UserMapper.toDtoList(us);
    }

    // async findByEmail(primaryEmail: string): Promise<UserDTO[]> {
    //     return await this.userModel.find({
    //         primaryEmail: primaryEmail,
    //     });
    // }

    /** Only for usernames that are being chosen; older ones stay valid. */
    assertUsernameAllowed(username: string) {
        if (!isUsernameAllowed(username)) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.INVALID_USERNAME,
                'A username cannot look like an e-mail address.',
            );
        }
    }

    async assertUserInfoValid(user: UserDTO | UserCreateDTO | UserRegisterDTO) {
        if (!user || !user.username || !user.primaryEmail) {
            throw new ErrorInformations(
                UBSUsersErrorConsts.EMPTY_DATA,
                'One or More Required informations are empty.',
            );
        }

        // Both are saved in lower case, so they must be compared that way.
        const username = UserMapper.lowerCased(user.username)!;
        const userWithPrimaryMail = await this.findByUsernameOrEmail(
            username,
            UserMapper.lowerCased(user.primaryEmail)!,
        );
        if (userWithPrimaryMail.length) {
            if (userWithPrimaryMail[0].username == username) {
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
