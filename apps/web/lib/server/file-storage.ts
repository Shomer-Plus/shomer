import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { ShomerDatabase, StorageAdapter } from "./household-types";

const EMPTY_DB: ShomerDatabase = {
  families: [],
  sessions: [],
  devices: [],
  pairingCodes: [],
  requests: [],
};

export function createFileStorage(filePath: string): StorageAdapter {
  let lockChain: Promise<void> = Promise.resolve();

  const readUnsafe = async (): Promise<ShomerDatabase> => {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<ShomerDatabase>;
      return {
        families: parsed.families ?? [],
        sessions: parsed.sessions ?? [],
        devices: parsed.devices ?? [],
        pairingCodes: parsed.pairingCodes ?? [],
        requests: parsed.requests ?? [],
      };
    } catch {
      return structuredClone(EMPTY_DB);
    }
  };

  const writeUnsafe = async (db: ShomerDatabase): Promise<void> => {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tmp, filePath);
  };

  return {
    read: readUnsafe,
    write: writeUnsafe,
    async update<T>(mutator: (db: ShomerDatabase) => Promise<T> | T): Promise<T> {
      let result!: T;
      const next = lockChain.then(async () => {
        const db = await readUnsafe();
        result = await mutator(db);
        await writeUnsafe(db);
      });
      lockChain = next.catch(() => {});
      await next;
      return result;
    },
  };
}
