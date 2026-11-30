function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

export const env = {
  get sessionSecret() {
    return required("SESSION_SECRET");
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  get appUrl() {
    return process.env.APP_URL ?? "http://localhost:3000";
  },
  get emailFrom() {
    return process.env.EMAIL_FROM ?? "";
  },
  get webhookSecret() {
    return process.env.EMAIL_WEBHOOK_SECRET ?? "";
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
};
