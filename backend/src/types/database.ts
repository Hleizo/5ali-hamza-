export class Problem extends Error {
  constructor(
    public status: number,
    message = "",
  ) {
    super(message);
  }
}
export interface Database {
  chat: (op:string,payload:Record<string,unknown>)=>Promise<unknown>;
  read: (rev: number) => Promise<Record<string, unknown>>;
  commit: (
    rev: number,
    key: string,
    data: Record<string, unknown>,
  ) => Promise<number>;
  upload: (hash: string, data: Buffer, type: string) => Promise<void>;
  download: (hash: string) => Promise<Blob>;
  size: (hash: string, type: string) => Promise<number>;
}
