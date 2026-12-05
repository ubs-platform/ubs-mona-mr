import { Capability } from "@ubs-platform/users-common";
import type { IGroupEntityCapability } from "@ubs-platform/users-repository";

export class EntityOwnershipGroupEntityCapability implements IGroupEntityCapability {
    entityGroup!: string;
    entityName!: string;
    capabilities: Capability[] = [];

    /**
     * @deprecated string tabanlı capability alanı yerine capabilities alanı kullanılacak.
     *
     */
    capability?: string;
}