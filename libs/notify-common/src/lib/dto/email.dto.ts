export class EmailDto {
  to: string;
  subject: string;
  templateName: string;
  specialVariables: any;
  language?: string;
  /** ISO date after which the mail is useless (dead link or code) and must not be sent. */
  expiresAt?: string;
}
