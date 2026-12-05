import { IUserCandidateModel } from './user.models';

export const USER_CANDIDATE_REPOSITORY = 'USERS_USER_CANDIDATE_REPOSITORY';

export interface IUserCandidateRepository {
    newModel(): IUserCandidateModel;
    findById(id: any): Promise<IUserCandidateModel | null>;
    findByActivationKey(activationKey: string): Promise<IUserCandidateModel | null>;

    /** Other candidates using this username or e-mail. */
    findConflicting(
        username: string,
        email: string,
        excludeId: any,
    ): Promise<IUserCandidateModel[]>;

    /** Saves a model obtained from this repository. */
    save(model: IUserCandidateModel): Promise<IUserCandidateModel>;
    deleteById(id: any): Promise<void>;
    deleteExpired(now: Date): Promise<void>;
}
