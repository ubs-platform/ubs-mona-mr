import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EmailService } from './email.service';
import { BaseCrudService } from '@ubs-platform/crud-base';
import {
    IUserMessageDto,
    IUserMessageSearch,
} from '@ubs-platform/feedback-common';
import { USER_MESSAGE_REPOSITORY } from '@ubs-platform/feedback-repository';
import type {
    IUserMessageModel,
    IUserMessageRepository,
} from '@ubs-platform/feedback-repository';

@Injectable()
export class UserMessageService extends BaseCrudService<
    IUserMessageModel,
    string,
    IUserMessageDto,
    IUserMessageDto,
    IUserMessageSearch
> {
    constructor(
        @Inject(USER_MESSAGE_REPOSITORY)
        private repository: IUserMessageRepository,
        private emailService: EmailService,
    ) {
        super(repository);
    }

    generateNewModel(): IUserMessageModel {
        return this.repository.newModel();
    }

    getIdFieldNameFromInput(i: IUserMessageDto): string {
        return i._id!;
    }
    getIdFieldNameFromModel(i: IUserMessageModel): string {
        return i._id!;
    }

    async afterCreate(i: IUserMessageDto): Promise<void> {
        await this.emailService.sentUserMessage(i);
    }

    async resolve(id: string, reply: string): Promise<IUserMessageDto> {
        const exist = await this.repository.resolve(id, reply);
        if (!exist) {
            throw new NotFoundException();
        }

        const out = await this.toOutput(exist);
        await this.emailService.sentUserMessageResolvedMail(out);
        return out;
    }

    toOutput(m: IUserMessageModel): IUserMessageDto | Promise<IUserMessageDto> {
        return {
            message: m.message,
            email: m.email,
            firstName: m.firstName,
            lastName: m.lastName,
            type: m.type,
            creationDate: m.creationDate,
            relatedUrl: m.relatedUrl,
            status: m.status,
            phoneNumber: m.phoneNumber,
            localeCode: m.localeCode,
            fileUrls:
                m.fileUrls?.map((a) => {
                    return {
                        url: a.url,
                        title: a.url,
                    };
                }) || [],
            summary: m.summary || 'WAITING',
            reply: m.reply,
            _id: m._id,
        } as IUserMessageDto;
    }
    moveIntoModel(
        model: IUserMessageModel,
        i: IUserMessageDto,
    ): IUserMessageModel | Promise<IUserMessageModel> {
        model.email = i.email;
        model.firstName = i.firstName;
        model.lastName = i.lastName;
        model.type = i.type;
        model.fileUrls = i.fileUrls;
        model._id = i._id;
        model.message = i.message;
        model.phoneNumber = i.phoneNumber;
        model.summary = i.summary;
        model.localeCode = i.localeCode;
        model.relatedUrl = i.relatedUrl;
        model.fileUrls =
            i.fileUrls?.map((a) => {
                return {
                    url: a.url,
                    title: a.url,
                };
            }) || [];
        if (model.creationDate == null) {
            model.creationDate = new Date();
        }
        if (model.status == null) {
            model.status = 'WAITING';
        }
        return model;
    }
    async searchParams(s?: Partial<IUserMessageSearch>): Promise<any> {
        return this.repository.searchQuery(s);
    }
}
