import {
    IApplicationSocialRestrictionModel,
    SocialRestrictionType,
} from './models';

export const SOCIAL_RESTRICTION_REPOSITORY = 'SOCIAL_RESTRICTION_REPOSITORY';

export interface IApplicationSocialRestrictionRepository {
    /** Restriction that is endless or lasts until at least `now`. */
    findActive(
        userId: string,
        restriction: SocialRestrictionType,
        now: Date,
    ): Promise<IApplicationSocialRestrictionModel | null>;

    create(
        fields: Omit<IApplicationSocialRestrictionModel, '_id'>,
    ): Promise<IApplicationSocialRestrictionModel>;

    /** Saves a model obtained from this repository. */
    save(
        model: IApplicationSocialRestrictionModel,
    ): Promise<IApplicationSocialRestrictionModel>;

    /** Deletes non-endless restrictions that ended before `now`; returns the count. */
    deleteExpired(now: Date): Promise<number>;

    deleteByUser(
        userId: string,
        restriction: SocialRestrictionType,
    ): Promise<void>;
}
