export class AppError extends Error {
  constructor(public status: number, public code: string, public data: Record<string, unknown> = {}) {
    super(code);
  }
}
export const notFound = () => new AppError(404, "not_found");
export const stale = (revision?: number) => new AppError(409, "stale", { revision });
