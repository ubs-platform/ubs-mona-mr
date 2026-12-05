import { Capability } from "@ubs-platform/users-common";
import type { IUserCapability } from "@ubs-platform/users-repository";

export class UserCapability implements IUserCapability {
    userId?: string;

    capabilities: Capability[] = [];

    /**
 * @deprecated
 */
    capability?: string;
}
