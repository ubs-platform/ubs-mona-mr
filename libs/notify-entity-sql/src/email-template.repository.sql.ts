import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    likeContains,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type { EmailTemplateSearch } from '@ubs-platform/notify-common';
import type { IEmailTemplateRepository } from '@ubs-platform/notify-repository';
import { FindOptionsWhere, Repository } from 'typeorm';
import { EmailTemplateEntity } from './email-template.entity';

@Injectable()
export class SqlEmailTemplateRepository
    extends TypeormRepositoryWrap<EmailTemplateEntity>
    implements IEmailTemplateRepository
{
    constructor(
        @InjectRepository(EmailTemplateEntity)
        repository: Repository<EmailTemplateEntity>,
    ) {
        super(repository, { defaultOrder: { name: 'ASC' } });
    }

    newModel(): EmailTemplateEntity {
        return this.repository.create();
    }

    async searchQuery(
        s?: Partial<EmailTemplateSearch>,
    ): Promise<FindOptionsWhere<EmailTemplateEntity>> {
        const where: FindOptionsWhere<EmailTemplateEntity> = {};
        if (s?.htmlContentContains != null) {
            where.htmlContent = likeContains(s.htmlContentContains);
        }
        if (s?.nameContains != null) {
            where.name = likeContains(s.nameContains);
        }
        return where;
    }
}
