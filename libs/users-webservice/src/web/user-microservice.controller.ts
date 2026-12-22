import {
    Controller,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { LegacyEventPattern } from '@ubs-platform/microservice-setup-util';
import { UserService, userAuthCacheKey } from '../services/user.service';
import {
    UserAuthBackendDTO,
} from '@ubs-platform/users-common';
import { ServiceAccountService } from '../services/service-account.service';
import { CacheManagerService } from '@ubs-platform/cache-manager';

@Controller()
export class UserMicroserviceController {
    CACHE_PREFIX_MSCTRL = 'usermsctrl';
    constructor(
        private userService: UserService,
        private cacheman: CacheManagerService,
        private serviceAccounts: ServiceAccountService,
    ) {

    }

    @MessagePattern('file-upload-PROFILE_PHOTO')
    async changeProfilePhoto(data: { userId: any }) {
        const category = 'PROFILE_PHOTO',
            name = data.userId;
        return { category, name, volatile: false, maxLimitBytes: 3000000 };
    }

    @MessagePattern('user-by-id')
    async findUserAuthFromId(id: any): Promise<UserAuthBackendDTO> {
        const u = await this.cacheman.getOrCallAsync(
            userAuthCacheKey(id),
            () => this.userService.findUserAuthBackend(id),
            { livetime: 1000, livetimeExtending: 'ON_GET' },
        );
        if (!u) {
            throw new HttpException('User not found', HttpStatus.NOT_FOUND);
        }
        return u;
    }

    /** Wrapped so that a rejected key is an answer rather than an empty reply. */
    @MessagePattern('user-by-api-key-hash')
    async findUserAuthFromApiKeyHash(
        keyHash: string,
    ): Promise<{ user: UserAuthBackendDTO | null }> {
        return { user: await this.serviceAccounts.verifyKeyHash(keyHash) };
    }

    @MessagePattern('user-by-login')
    async findUserAuthFromLogin(login: string): Promise<UserAuthBackendDTO> {
        const u = await this.cacheman.getOrCallAsync(
            `${this.CACHE_PREFIX_MSCTRL} findUserAuthFromLogin ${login}`,
            () =>
                this.userService.findUserByLogin({
                    login,
                    password: '',
                }),
            { livetime: 1000, livetimeExtending: 'ON_GET' },
        );
        if (!u) {
            throw new HttpException('User not found', HttpStatus.NOT_FOUND);
        }
        return u as UserAuthBackendDTO;
    }

    /**
     * Daha önceki metot ismi ırkçı bir ifade içeriyordu. Ancak bu ırkçılıktan ziyade bir south park şakasıydı. 
     * Kyle karakterini çok seviyordum ve Cartman ile atışmaları komikti. 
     * Kyle Candır 💚 ama artık proje ciddi bir proje olduğu için easter eggler maalesef siliniyor, bir de 
     * South Park yaratıcıları tarafından bir davayı kaldıramazdım... üzgünüm
     * @param param0 
     * @returns 
     */
    @MessagePattern('user-role-check')
    async hasUserRoleOrAdmin({
        userId,
        role,
    }: {
        userId: string;
        role: string;
    }): Promise<boolean> {
        return await this.cacheman.getOrCallAsync(
            `${this.CACHE_PREFIX_MSCTRL} hasUserRoleOrAdmin ${userId} ${role}`,
            () => this.userService.hasUserRoleAtLeastOneOrAdmin(userId, role),
            { livetime: 1000, livetimeExtending: 'ON_GET' },
        );
    }

    @LegacyEventPattern('user-role-insert')
    async insertRole({
        userId,
        role,
    }: {
        userId: string;
        role: string;
    }): Promise<void> {
        await this.userService.insertRole(userId, role);
    }

    @LegacyEventPattern('user-role-remove')
    async removeRole(userId: string, role: string): Promise<void> {
        await this.userService.removeRole(userId, role);
    }
}
