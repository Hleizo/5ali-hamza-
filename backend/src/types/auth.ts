export type VerifyUser = (token: string) => Promise<string | null>;
declare global {
  namespace Express {
    interface Request {
      ownerId?: string;
    }
  }
}
