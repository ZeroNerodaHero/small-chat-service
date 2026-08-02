import express, { type NextFunction, type Request, type Response } from "express";
import { assertConfig, config } from "./config";
import { createRoom, redis } from "./redis";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { chatRouter } from "./routes/chat";

async function main(): Promise<void> {
  assertConfig();
  await redis.connect();

  if (await createRoom(config.defaultRoom)) {
    console.log(`[api] created default room '${config.defaultRoom}'`);
  }

  const app = express();
  app.use(express.json({ limit: "64kb" }));

  app.use(chatRouter);
  app.use(authRouter);
  app.use("/admin", adminRouter);

  app.get("/health", async (_req, res) => {
    try {
      await redis.ping();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "invalid JSON body" });
      return;
    }
    console.error("[api] unhandled error:", err);
    res.status(500).json({ error: "internal server error" });
  });

  app.listen(config.port, () => {
    console.log(`[api] listening on :${config.port}`);
  });
}

main().catch((err) => {
  console.error("[api] fatal:", err);
  process.exit(1);
});
