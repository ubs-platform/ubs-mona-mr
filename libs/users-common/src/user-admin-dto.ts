import type { ApiKeyPrincipalDTO } from './api-key';
import type { UserKind } from './user-dto';

export class UserAuthBackendDTO {
  username: string;
  primaryEmail: string;
  name: string;
  surname: string;
  id: string;
  suspended: boolean;
  suspendReason: string;
  roles: string[];
  localeCode: string;
  active: boolean;
  /** Session generation; see `tokenVersionMatches`. Absent means 0. */
  tokenVersion?: number;
  /** Absent means HUMAN. */
  kind?: UserKind;
  /** Present only when the request was made with an API key. */
  apiKey?: ApiKeyPrincipalDTO;
}
