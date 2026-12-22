import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Put,
    UseGuards,
} from '@nestjs/common';
import {
    ApiKeyCreateDTO,
    ServiceAccountCreateDTO,
    UserAuthBackendDTO,
} from '@ubs-platform/users-common';
import { Roles, RolesGuard } from '@ubs-platform/users-roles';
import { JwtAuthLocalGuard } from '../guard/jwt-local.guard';
import { CurrentUser } from '../local-current-user-decorator';
import { ServiceAccountService } from '../services/service-account.service';

@Controller('_adm_/service-account')
@Roles(['ADMIN'])
@UseGuards(JwtAuthLocalGuard, RolesGuard)
export class ServiceAccountAdminController {
    constructor(private serviceAccounts: ServiceAccountService) {}

    @Get()
    list() {
        return this.serviceAccounts.list();
    }

    @Post()
    create(@Body() body: ServiceAccountCreateDTO) {
        return this.serviceAccounts.create(body);
    }

    @Put(':id/suspended')
    setSuspended(
        @Param('id') id: string,
        @Body() body: { suspended: boolean },
    ) {
        return this.serviceAccounts.setSuspended(id, body?.suspended);
    }

    @Get(':id/api-key')
    listKeys(@Param('id') id: string) {
        return this.serviceAccounts.listKeys(id);
    }

    @Post(':id/api-key')
    createKey(
        @Param('id') id: string,
        @Body() body: ApiKeyCreateDTO,
        @CurrentUser() currentUser: UserAuthBackendDTO,
    ) {
        return this.serviceAccounts.createKey(id, body, currentUser);
    }

    @Delete(':id/api-key/:keyId')
    revokeKey(@Param('id') id: string, @Param('keyId') keyId: string) {
        return this.serviceAccounts.revokeKey(id, keyId);
    }
}
