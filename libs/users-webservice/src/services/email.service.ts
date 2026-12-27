import { Inject, Injectable } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { EmailDto } from '../dto/email.dto';
import { UserDTO, UserFullDto } from '@ubs-platform/users-common';
import type { IUserModel as User } from '@ubs-platform/users-repository';
import { MICROSERVICE_CLIENT } from '@ubs-platform/microservice-setup-util';

@Injectable()
export class EmailService {
    constructor(
        @Inject(MICROSERVICE_CLIENT) 
        private eventClient: ClientKafka,
    ) {}

    sendEmail(
        user: UserDTO | UserFullDto | User,
        subjectGlobalVariable: string,
        messageTemplateName: string,
        otherVariables: {},
        expiresAt?: Date,
    ) {
        if (user.kind === 'SERVICE') {
            return; // service accounts have no mailbox
        }
        // Mails with a limited lifetime use their own subject so AES can bound their retries.
        const pattern = expiresAt ? 'email-expiring' : 'email-reset';
        this.eventClient.emit(pattern, {
            to: user.primaryEmail,
            language: user.localeCode,
            subject: `{{global:${subjectGlobalVariable}}}`,
            templateName: messageTemplateName,
            expiresAt: expiresAt?.toISOString(),
            specialVariables: {
                ...otherVariables,
                userfirstname: user.name,
                userlastname: user.surname,
            },
        });
    }
}
