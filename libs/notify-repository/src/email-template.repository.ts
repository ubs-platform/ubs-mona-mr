import type { IRepositoryWrap } from '@ubs-platform/crud-base';
import type { EmailTemplateSearch } from '@ubs-platform/notify-common';
import { IEmailTemplateModel } from './email-template.model';

/** Nest injection token for {@link IEmailTemplateRepository}. */
export const EMAIL_TEMPLATE_REPOSITORY = 'NOTIFY_EMAIL_TEMPLATE_REPOSITORY';

export interface IEmailTemplateRepository extends IRepositoryWrap<
    IEmailTemplateModel,
    string,
    unknown
> {
    /** Creates an unsaved model instance for this repository. */
    newModel(): IEmailTemplateModel;

    /** Translates a search DTO into this repository's native filter. */
    searchQuery(s?: Partial<EmailTemplateSearch>): Promise<unknown>;
}
