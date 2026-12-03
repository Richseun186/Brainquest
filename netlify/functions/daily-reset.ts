export const config = { schedule: "0 * * * *" };

export default async function dailyReset() {
  const baseUrl = process.env.AUTH_URL || process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!baseUrl || !secret) {
    throw new Error("AUTH_URL (or Netlify URL) and CRON_SECRET are required.");
  }

  const response = await fetch(new URL("/api/cron/daily-reset", baseUrl), {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Daily reset job failed with status ${response.status}.`);
  }
}
