import { IEmailChangeRequestModel } from './user.models';

export const EMAIL_CHANGE_REQUEST_REPOSITORY =
    'USERS_EMAIL_CHANGE_REQUEST_REPOSITORY';

export interface IEmailChangeRequestRepository {
    newModel(): IEmailChangeRequestModel;
    /** Saves a model obtained from this repository. */
    save(model: IEmailChangeRequestModel): Promise<IEmailChangeRequestModel>;
    findForUser(id: any, userId: string): Promise<IEmailChangeRequestModel | null>;
    deleteExpired(now: Date): Promise<void>;
}
