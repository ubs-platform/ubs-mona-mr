import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, isValidObjectId, Model } from 'mongoose';
import { MongooseSearchUtil } from '@ubs-platform/crud-base';
import type {
    IUserModel,
    IUserRepository,
} from '@ubs-platform/users-repository';
import { User } from './user.model';

@Injectable()
export class MongoUserRepository implements IUserRepository {
    constructor(@InjectModel(User.name) private readonly model: Model<User>) {}

    newModel() {
        return new this.model();
    }

    async findAll() {
        return this.model.find().exec();
    }

    async findPage(page: number | string, size: number | string) {
        return MongooseSearchUtil.modelSearch<IUserModel>(
            this.model,
            size,
            page,
            {},
        );
    }

    async findById(id: any) {
        return this.model.findById(id).exec();
    }

    async findServiceAccounts() {
        return this.model.find({ kind: 'SERVICE' }).sort({ name: 1 }).exec();
    }

    async findServiceAccount(id: any) {
        if (!isValidObjectId(id)) return null;
        return this.model.findOne({ _id: id, kind: 'SERVICE' }).exec();
    }

    async count() {
        return this.model.countDocuments().exec();
    }

    async findByUsernameOrEmail(username: string, email: string) {
        return this.model
            .find({ $or: [{ username: username }, { primaryEmail: email }] })
            .exec();
    }

    async findOneByLogin(login: string) {
        return this.model
            .findOne({
                kind: { $ne: 'SERVICE' },
                $or: [{ username: login }, { primaryEmail: login }],
            })
            .exec();
    }

    async findByEmailExcludingId(email: string, excludeId: any) {
        return this.model
            .find({ primaryEmail: email, _id: { $ne: excludeId } })
            .exec();
    }

    async findOneByEmail(email: string) {
        return this.model.findOne({ primaryEmail: email }).exec();
    }

    async existsByUsername(username: string) {
        return !!(await this.model.exists({ username }).exec());
    }

    async hasRoleOrAdmin(userId: string, role: string) {
        if (!isValidObjectId(userId)) return false;
        return !!(await this.model
            .exists({ _id: userId, roles: { $in: ['ADMIN', role] } })
            .exec());
    }

    async findTokenVersion(id: any) {
        const u = await this.model.findById(id, { tokenVersion: 1 }).exec();
        return u?.tokenVersion;
    }

    async incrementTokenVersion(id: any) {
        const u = await this.model
            .findByIdAndUpdate(
                id,
                { $inc: { tokenVersion: 1 } },
                { returnDocument: 'after' },
            )
            .exec();
        return u ? u.tokenVersion : null;
    }

    async save(model: IUserModel) {
        return (model as HydratedDocument<User>).save();
    }

    async deleteById(id: any) {
        await this.model.deleteOne({ _id: id }).exec();
    }
}
