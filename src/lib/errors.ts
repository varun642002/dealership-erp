/** Throw inside an action handler to abort (and roll back) with a message shown to the user. */
export class UserError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "UserError";
    this.fieldErrors = fieldErrors;
  }
}
