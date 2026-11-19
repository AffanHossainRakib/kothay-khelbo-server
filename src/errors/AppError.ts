export class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string, affan: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = "AppError";
    Error.captureStackTrace(this, this.constructor);
  }
}
