/** SERVICE users are automation accounts: they cannot sign in, only hold API keys. */
export type UserKind = 'HUMAN' | 'SERVICE';

export class UserDTO {
  username: string;
  primaryEmail: string;
  name: string;
  surname: string;
  id: string;
  /** Absent means HUMAN. */
  kind?: UserKind;
  suspended: boolean;
  suspendReason: string;
  active: boolean;
  localeCode: string;
}
