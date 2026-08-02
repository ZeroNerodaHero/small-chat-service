import { randomUUID } from "crypto";
import { createClient } from "redis";
import { config } from "./config";

export const redis = createClient({ url: config.redisUrl });

redis.on("error", (err) => {
  console.error("[redis] client error:", err);
});

const ROOMS_KEY = "chat:rooms";
const roomKey = (room: string) => `chat:room:${room}`;

export interface ChatMessage {
  id: string;
  room: string;
  name?: string;
  message: string;
  imageLinks: string[];
  timestamp: number;
}

export async function pushMessage(msg: ChatMessage): Promise<void> {
  const key = roomKey(msg.room);
  await redis
    .multi()
    .lPush(key, JSON.stringify(msg))
    .lTrim(key, 0, config.maxMessagesPerRoom - 1)
    .exec();
}

export async function roomExists(room: string): Promise<boolean> {
  return Boolean(await redis.sIsMember(ROOMS_KEY, room));
}

const WELCOME_MESSAGE = "you have successfully created a chatroom";

/** Registers the room and seeds it with a welcome message. Returns false if it already existed. */
export async function createRoom(room: string): Promise<boolean> {
  const added = await redis.sAdd(ROOMS_KEY, room);
  if (Number(added) === 0) return false;
  await pushMessage({
    id: randomUUID(),
    room,
    name: "system",
    message: WELCOME_MESSAGE,
    imageLinks: [],
    timestamp: Date.now(),
  });
  return true;
}

/** Newest-first; head of the list is the most recent message. */
export async function fetchMessages(
  room: string,
  limit: number,
  offset: number
): Promise<ChatMessage[]> {
  const raw = await redis.lRange(roomKey(room), offset, offset + limit - 1);
  return raw.map((r) => JSON.parse(r) as ChatMessage);
}

export async function deleteMessage(room: string, id: string): Promise<boolean> {
  // Rooms are capped at a few hundred messages, so a full scan is fine.
  const raw = await redis.lRange(roomKey(room), 0, -1);
  const target = raw.find((r) => (JSON.parse(r) as ChatMessage).id === id);
  if (!target) return false;
  const removed = await redis.lRem(roomKey(room), 1, target);
  return removed > 0;
}

export async function deleteRoom(room: string): Promise<boolean> {
  const [deleted] = await redis
    .multi()
    .del(roomKey(room))
    .sRem(ROOMS_KEY, room)
    .exec();
  return Number(deleted) > 0;
}
