export const config = {
  port: parseInt(process.env.PORT ?? "3000", 10),
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  maxMessagesPerRoom: parseInt(process.env.MAX_MESSAGES_PER_ROOM ?? "500", 10),
  defaultRoom: process.env.DEFAULT_ROOM ?? "helloworld",
};

export function assertConfig(): void {
  if (!config.adminPassword) {
    throw new Error("ADMIN_PASSWORD env var must be set");
  }
}
