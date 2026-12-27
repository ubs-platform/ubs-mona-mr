import { Body, Controller, Post } from '@nestjs/common';
import { GlobalVariableService } from '../service/global-variable.service';
import { EmailService } from '../service/email.service';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { LegacyEventPattern } from '@ubs-platform/microservice-setup-util';
import { EmailDto } from '@ubs-platform/notify-common';

@Controller('email')
export class EmailController {
    constructor(public s: EmailService) {}

    @Post()
    public async sendEmail(@Body() mail: EmailDto) {
        await this.s.sendWithTemplate(mail);
    }

    @LegacyEventPattern('email-reset')
    public async sendMailBg(@Payload() mail: EmailDto) {
        console.info('Send mail request to ' + mail.to);
        await this.s.sendWithTemplate(mail);
    }

    @LegacyEventPattern('email-expiring')
    public async sendExpiringMailBg(@Payload() mail: EmailDto) {
        await this.sendMailBg(mail);
    }
}
