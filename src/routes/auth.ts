import { Router } from "express";
import { checkPassword } from "../auth";
import { authSchema } from "../validate";

export const authRouter = Router();

authRouter.post("/auth", (req, res) => {
  const parsed = authSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  res.json({ ok: checkPassword(parsed.data.password) });
});
