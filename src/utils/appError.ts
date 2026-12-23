/**
 * Custom application error with an HTTP status code and optional validation details.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: Record<string, string>;

  constructor(
    statusCode: number,
    message: string,
    details?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
  }
}
