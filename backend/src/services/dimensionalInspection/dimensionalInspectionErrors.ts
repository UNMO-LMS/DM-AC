export class DimensionalInspectionError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400,
    public code?: string
  ) {
    super(message);
    this.name = "DimensionalInspectionError";
  }

  get status(): number {
    return this.statusCode;
  }
}
