import { randomUUID } from "crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { fetchMessages, pushMessage, roomExists, type ChatMessage } from "../redis";
import { fetchChatQuerySchema, newMessageSchema } from "../validate";

export const chatRouter = Router();

const postLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many messages, slow down" },
});

chatRouter.get("/fetch-chat", async (req, res) => {
  const parsed = fetchChatQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  const { room, limit, offset } = parsed.data;
  if (!(await roomExists(room))) {
    res.status(404).json({ error: "room does not exist" });
    return;
  }
  const messages = await fetchMessages(room, limit, offset);
  res.json({ room, messages });
});

chatRouter.post("/new-message", postLimiter, async (req, res) => {
  const parsed = newMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  const { room, message, name, imageLinks } = parsed.data;
  if (!(await roomExists(room))) {
    res.status(404).json({ error: "room does not exist (rooms are created by an admin)" });
    return;
  }
  const msg: ChatMessage = {
    id: randomUUID(),
    room,
    ...(name !== undefined && { name }),
    message,
    imageLinks,
    timestamp: Date.now(),
  };
  await pushMessage(msg);
  res.status(201).json(msg);
});
