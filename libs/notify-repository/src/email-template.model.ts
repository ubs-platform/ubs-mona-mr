/** Persisted shape of an e-mail template, independent of the database. */
export interface IEmailTemplateModel {
    _id?: string;
    htmlContent?: string;
    name?: string;
}
