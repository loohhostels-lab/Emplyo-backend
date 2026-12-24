/**
 * Custom application error with an HTTP status code, optional field details, and optional machine-readable error code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: Record<string, string>;
  public readonly errorCode?: string;

  constructor(
    statusCode: number,
    message: string,
    details?: Record<string, string>,
    errorCode?: string,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
    this.errorCode = errorCode;
  }
}
