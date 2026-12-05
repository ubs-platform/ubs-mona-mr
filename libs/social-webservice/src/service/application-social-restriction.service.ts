import { Inject, Injectable } from '@nestjs/common';
import { SOCIAL_RESTRICTION_REPOSITORY } from '@ubs-platform/social-repository';
import type {
    IApplicationSocialRestrictionModel,
    IApplicationSocialRestrictionRepository,
} from '@ubs-platform/social-repository';
import {
    ApplicationSocialRestrictionAddDTO,
    ApplicationSocialRestrictionDTO,
    ApplicationSocialRestrictionSearchDTO,
} from '@ubs-platform/social-common';

@Injectable()
export class ApplicationSocialRestrictionService {
    constructor(
        @Inject(SOCIAL_RESTRICTION_REPOSITORY)
        private readonly restrictions: IApplicationSocialRestrictionRepository,
    ) {}

    // Kullanıcıya yorum yapma engeli ekleme. Tarih yoksa endless true olacak
    async restrictUser(
        restrictionAdd: ApplicationSocialRestrictionAddDTO,
    ): Promise<ApplicationSocialRestrictionDTO> {
        let untilDateUtc: Date;
        const dateLnth = restrictionAdd.until?.trim()?.length;
        const endless = dateLnth == null || dateLnth == 0;

        if (!endless) {
            const date = new Date(restrictionAdd.until!);
            // 
            untilDateUtc = new Date(
                Date.UTC(
                    date.getUTCFullYear(),
                    date.getUTCMonth(),
                    date.getUTCDate(),
                    date.getUTCHours(),
                    date.getUTCMinutes(),
                    date.getUTCSeconds(),
                ),
            );
        }

        const until = untilDateUtc!;
        const ovo = await this.userRestrictionDetailsRaw(restrictionAdd);
        if (ovo) {
            ovo.endless = endless;
            ovo.until = until;
            ovo.note = restrictionAdd.note;
            await this.restrictions.save(ovo);
            return this.toDto(ovo)!;
        } else {
            const restriction = await this.restrictions.create({
                userId: restrictionAdd.userId,
                restriction: restrictionAdd.restriction,
                until,
                note: restrictionAdd.note,
                endless,
            });
            return this.toDto(restriction)!;
        }
    }

    async userRestrictionDetailsRaw(
        restrictionSearch: ApplicationSocialRestrictionSearchDTO,
    ) {
        await this.cleanExpired();
        console.info(new Date());
        const data = await this.restrictions.findActive(
            restrictionSearch.userId,
            restrictionSearch.restriction,
            new Date(),
        );
        console.info(data);
        return data;
    }

    async cleanExpired() {
        const deletedCount = await this.restrictions.deleteExpired(new Date());
        console.info({ deletedCount });
    }

    // Kullanıcının yorum yapma engelinin olup olmadığını kontrol etme
    async userRestrictionDetails(
        restrictionSearch: ApplicationSocialRestrictionSearchDTO,
    ): Promise<ApplicationSocialRestrictionDTO> {
        const restriction =
            await this.userRestrictionDetailsRaw(restrictionSearch);
        return this.toDto(restriction!)!;
    }

    private toDto(
        restriction?: IApplicationSocialRestrictionModel | null,
    ): ApplicationSocialRestrictionDTO | null {
        if (restriction) {
            return {
                userId: restriction.userId,
                restriction: restriction.restriction,
                endless: restriction.endless,
                until: restriction.until?.toISOString(),
                note: restriction.note,
            } as ApplicationSocialRestrictionDTO;
        } else {
            return null;
        }
    }

    async isUserRestrictedFrom(
        restrictionSearch: ApplicationSocialRestrictionSearchDTO,
    ): Promise<boolean> {
        return !(await this.userRestrictionDetails(restrictionSearch));
    }

    async removeCommentRestriction(
        restrictionRemove: ApplicationSocialRestrictionSearchDTO,
    ): Promise<void> {
        await this.restrictions.deleteByUser(
            restrictionRemove.userId,
            restrictionRemove.restriction,
        );
    }
}
