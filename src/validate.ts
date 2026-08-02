import { z } from "zod";

export const roomName = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, "room must match [a-zA-Z0-9_-]");

const httpUrl = z
  .url()
  .max(2048)
  .refine((u) => u.startsWith("http://") || u.startsWith("https://"), {
    message: "image links must be http(s) URLs",
  });

export const newMessageSchema = z.object({
  room: roomName,
  message: z.string().min(1).max(2000),
  name: z.string().min(1).max(32).optional(),
  imageLinks: z.array(httpUrl).max(8).default([]),
});

export const fetchChatQuerySchema = z.object({
  room: roomName,
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const authSchema = z.object({
  password: z.string().min(1).max(256),
});

export const deleteMessageSchema = z.object({
  room: roomName,
  id: z.uuid(),
});

export const roomBodySchema = z.object({
  room: roomName,
});
