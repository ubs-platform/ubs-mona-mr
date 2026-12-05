import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { MongoRepositoryWrap } from '@ubs-platform/crud-base';
import { GreenhatProjectSearchDTO } from '@ubs-platform/greenhat-common';
import type {
    GreenhatId,
    IDocProjectRepository,
} from '@ubs-platform/greenhat-repository';
import { DocProject } from './entities';

/** Matches no document; used when an id restriction is empty. */
const NO_MATCH_ID = '000000000000000000000000';

@Injectable()
export class MongoDocProjectRepository
    extends MongoRepositoryWrap<DocProject>
    implements IDocProjectRepository
{
    constructor(@InjectModel(DocProject.name) model: Model<DocProject>) {
        super(model);
    }

    newModel(): DocProject {
        return new this.m();
    }

    async searchQuery(
        s?: Partial<GreenhatProjectSearchDTO>,
        restrictToIds?: string[],
    ): Promise<FilterQuery<DocProject>> {
        const where: FilterQuery<DocProject> = {};

        if (s?._id) {
            where._id = s._id;
        }

        if (s?.slug) {
            where.slug = s.slug;
        }

        if (s?.titleContains) {
            where.title = { $regex: `.*${s.titleContains}.*`, $options: 'i' };
        }

        if (s?.deactivated === 'ONLY_DEACTIVATED') {
            where.deactivated = true;
        } else if (s?.deactivated === 'ALL') {
            // no-op
        } else {
            where.deactivated = false;
        }

        if (restrictToIds) {
            where._id = {
                $in: restrictToIds.length > 0 ? restrictToIds : [NO_MATCH_ID],
            };
        }

        return where;
    }

    async findActive(id: GreenhatId | string) {
        return this.m.findOne({ _id: id, deactivated: false }).exec();
    }

    async softDelete(id: string, updatedBy?: string) {
        const existing = await this.m.findById(id).exec();
        if (!existing) {
            return null;
        }
        existing.deactivated = true;
        existing.updatedBy = updatedBy || existing.updatedBy;
        await existing.save();
        return existing;
    }
}
