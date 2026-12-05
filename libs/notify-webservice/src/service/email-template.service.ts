import { Inject, Injectable } from '@nestjs/common';
import {
    EmailTemplateDTO,
    EmailTemplateSearch,
} from '@ubs-platform/notify-common';
import { BaseCrudService } from '@ubs-platform/crud-base';
import { EMAIL_TEMPLATE_REPOSITORY } from '@ubs-platform/notify-repository';
import type {
    IEmailTemplateModel,
    IEmailTemplateRepository,
} from '@ubs-platform/notify-repository';

@Injectable()
export class EmailTemplateService extends BaseCrudService<
    IEmailTemplateModel,
    string,
    EmailTemplateDTO,
    EmailTemplateDTO,
    EmailTemplateSearch
> {
    constructor(
        @Inject(EMAIL_TEMPLATE_REPOSITORY)
        private repository: IEmailTemplateRepository,
    ) {
        super(repository);
    }

    generateNewModel(): IEmailTemplateModel {
        return this.repository.newModel();
    }

    getIdFieldNameFromInput(i: EmailTemplateDTO): string {
        return i._id!;
    }

    getIdFieldNameFromModel(i: IEmailTemplateModel): string {
        return i._id as string;
    }

    async searchParams(s?: Partial<EmailTemplateSearch>): Promise<any> {
        return this.repository.searchQuery(s);
    }

    toOutput(
        m: IEmailTemplateModel,
    ): EmailTemplateDTO | Promise<EmailTemplateDTO> {
        return {
            htmlContent: m.htmlContent as string,
            name: m.name?.toString() as string,
            _id: m._id as string,
        };
    }

    moveIntoModel(
        model: IEmailTemplateModel,
        i: EmailTemplateDTO,
    ): IEmailTemplateModel | Promise<IEmailTemplateModel> {
        model.htmlContent = i.htmlContent;
        model.name = i.name;
        return model;
    }
}
