import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { MongoRepositoryWrap } from '@ubs-platform/crud-base';
import { EmailTemplateSearch } from '@ubs-platform/notify-common';
import type { IEmailTemplateRepository } from '@ubs-platform/notify-repository';
import { EmailTemplate } from './email-template.model';

@Injectable()
export class MongoEmailTemplateRepository
    extends MongoRepositoryWrap<EmailTemplate>
    implements IEmailTemplateRepository
{
    constructor(@InjectModel(EmailTemplate.name) model: Model<EmailTemplate>) {
        super(model);
    }

    newModel(): EmailTemplate {
        return new this.m();
    }

    async searchQuery(
        s?: Partial<EmailTemplateSearch>,
    ): Promise<FilterQuery<EmailTemplate>> {
        const searchQueries: FilterQuery<EmailTemplate> = {};
        if (s) {
            if (s.htmlContentContains != null) {
                searchQueries.htmlContent = {
                    // like search
                    $regex: '.*' + s.htmlContentContains + '.*',
                };
            }

            if (s.nameContains != null) {
                searchQueries.name = {
                    // like search
                    $regex: '.*' + s.nameContains + '.*',
                };
            }
        }
        return searchQueries;
    }
}
