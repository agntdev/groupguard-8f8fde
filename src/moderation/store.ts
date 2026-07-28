import type { Ctx } from "../bot.js";
import type { DOStub, WorkerEnv } from "../toolkit/session/durable.js";
import { emptyGroup, type GroupRecord } from "./types.js";

type RedisClient = { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<unknown> };

interface RecordStore {
  read(groupId: number): Promise<GroupRecord>;
  write(groupId: number, record: GroupRecord): Promise<void>;
}

class DurableObjectStore implements RecordStore {
  constructor(private readonly env: WorkerEnv) {}
  private stub(groupId: number): DOStub {
    return this.env.CHAT_DO.get(this.env.CHAT_DO.idFromName(`group:${groupId}`));
  }
  async read(groupId: number): Promise<GroupRecord> {
    const response = await this.stub(groupId).fetch("https://do/moderation", { method: "GET" });
    if (response.status === 204) return emptyGroup();
    return (await response.json()) as GroupRecord;
  }
  async write(groupId: number, record: GroupRecord): Promise<void> {
    await this.stub(groupId).fetch("https://do/moderation", {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(record),
    });
  }
}

class RedisRecordStore implements RecordStore {
  constructor(private readonly client: RedisClient) {}
  private key(groupId: number): string { return `groupguard:group:${groupId}`; }
  async read(groupId: number): Promise<GroupRecord> {
    const raw = await this.client.get(this.key(groupId));
    if (!raw) return emptyGroup();
    try { return JSON.parse(raw) as GroupRecord; } catch { return emptyGroup(); }
  }
  async write(groupId: number, record: GroupRecord): Promise<void> {
    await this.client.set(this.key(groupId), JSON.stringify(record));
  }
}

async function redisStore(): Promise<RecordStore | undefined> {
  if (typeof process === "undefined" || !process.env.REDIS_URL) return undefined;
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  // ioredis is already the toolkit's production persistence dependency.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const module: any = require("ioredis");
  const Redis = module.default ?? module.Redis ?? module;
  return new RedisRecordStore(new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null }) as RedisClient);
}

/** Returns real persistent storage only; it never substitutes process memory. */
export async function moderationStore(ctx: Ctx): Promise<RecordStore | undefined> {
  const env = (ctx as Ctx & { env?: WorkerEnv }).env;
  if (env?.CHAT_DO) return new DurableObjectStore(env);
  return redisStore();
}

export async function updateGroup<T>(ctx: Ctx, groupId: number, change: (group: GroupRecord) => T): Promise<T | undefined> {
  const store = await moderationStore(ctx);
  if (!store) return undefined;
  const group = await store.read(groupId);
  const result = change(group);
  await store.write(groupId, group);
  return result;
}
