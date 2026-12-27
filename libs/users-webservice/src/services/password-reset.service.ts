import { HttpException, Inject, Injectable } from '@nestjs/common';
import { PW_RESET_REQUEST_REPOSITORY } from '@ubs-platform/users-repository';
import type { IPwResetRequestRepository } from '@ubs-platform/users-repository';
import { UserService } from './user.service';
import { ClientKafka, ClientProxy } from '@nestjs/microservices';
import { EmailDto } from '../dto/email.dto';
import { lastValueFrom } from 'rxjs';
import { exec } from 'child_process';
import { UserDTO } from '@ubs-platform/users-common';
import { EmailService } from './email.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class PasswordResetService {
    constructor(
        private uservice: UserService,
        @Inject(PW_RESET_REQUEST_REPOSITORY)
        private requests: IPwResetRequestRepository,
        private emailService: EmailService,
    ) {
        // this.eventClient.subscribeToResponseOf('email-reset.reply');
    }

    async has(id: any) {
        return (await this.requests.findActive(id, new Date())) != null;
    }

    @Cron('* */5 * * * *')
    async handleCron() {
        await this.requests.deleteExpired(new Date());
    }

    public async insertNewRequest(username: string, origin?: string) {
        const EXPIRE_AFTER = 120;

        const u = await this.uservice.findUserByLogin({
            login: username,
            password: '',
        });
        // Removes expired requests and older requests of this user.
        await this.requests.deleteExpiredOrForUser(new Date(), u?.id);
        if (u && u.kind !== 'SERVICE') {
            const exp = new Date();
            exp.setMinutes(exp.getMinutes() + EXPIRE_AFTER);
            const ech = await this.requests.create(u.id, exp);
            // return { approveId: ech.id };
            this.sendChangePwLink(u, origin!, ech._id, exp);
        }
    }

    public async approve(pwResetId: string, newPassword: string) {
        const exist = await this.requests.findActive(pwResetId, new Date());
        if (exist) {
            await this.uservice.changePasswordForgor(exist.userId, newPassword);
            await this.requests.deleteById(exist._id);
            // await this.sendPasswordChangedMail(exist.userId);
        } else {
            throw new HttpException('No records found', 404);
        }
    }

    private sendChangePwLink(
        u: UserDTO,
        origin: string,
        echId: string,
        expiresAt: Date,
    ) {
        this.emailService.sendEmail(
            u,
            'password-reset-short',
            'ubs-pwreset',
            {
                link:
                    origin +
                    process.env['U_USERS_PW_RESET_URL']?.replace(':id', echId),
            },
            expiresAt,
        );
    }
}
