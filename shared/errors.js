// One error type for the whole app. It carries an HTTP status code, so the server
// can answer with it and the browser-only (demo) mode can throw exactly the same errors.
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.fields = fields; // optional { fieldName: 'message' } for form validation errors
  }
}

export const notFound = (what = 'Ticket') => new HttpError(404, `${what} not found`);

export const invalid = (fields, message = 'Please fix the highlighted fields') =>
  new HttpError(400, message, fields);
