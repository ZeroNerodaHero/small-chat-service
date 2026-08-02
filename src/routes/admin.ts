import { Router } from "express";
import { requireAdmin } from "../auth";
import { createRoom, deleteMessage, deleteRoom } from "../redis";
import { deleteMessageSchema, roomBodySchema } from "../validate";

export const adminRouter = Router();

adminRouter.use(requireAdmin);

adminRouter.post("/room", async (req, res) => {
  const parsed = roomBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  const created = await createRoom(parsed.data.room);
  if (!created) {
    res.status(409).json({ error: "room already exists" });
    return;
  }
  res.status(201).json({ ok: true, room: parsed.data.room });
});

adminRouter.delete("/message", async (req, res) => {
  const parsed = deleteMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  const { room, id } = parsed.data;
  const deleted = await deleteMessage(room, id);
  if (!deleted) {
    res.status(404).json({ error: "message not found" });
    return;
  }
  res.json({ ok: true });
});

adminRouter.delete("/room", async (req, res) => {
  const parsed = roomBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  const deleted = await deleteRoom(parsed.data.room);
  if (!deleted) {
    res.status(404).json({ error: "room not found" });
    return;
  }
  res.json({ ok: true });
});
