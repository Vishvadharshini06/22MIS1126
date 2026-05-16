// notification_app_be/src/index.js
// Fetches notifications from the evaluation API and prints the top-10
// priority inbox using the min-heap algorithm.
// All logging goes through the shared Logging Middleware.

import fetch from "node-fetch";
import { initLogger, Log } from "../../logging_middleware/src/logger/logger.js";
import { getTopN } from "./priorityInbox.js";

// ─── Logger init ─────────────────────────────────────────────────────────────
initLogger({
  email: "vishvadhashini.a2022@vitstudent.ac.in",
  name: "Vishvadharshini A",
  rollNo: "22MIS1126",
  accessCode: "SfFuWg",
  clientID: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
});

const BASE_URL = "http://4.224.186.213/evaluation-service";

// ─── Auth ─────────────────────────────────────────────────────────────────────
let _token = null;
let _tokenExpiry = 0;

async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  if (_token && now < _tokenExpiry - 60) return _token;

  await Log("backend", "info", "auth", "Requesting new auth token");

  const res = await fetch(`${BASE_URL}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "vishvadhashini.a2022@vitstudent.ac.in",
      name: "Vishvadharshini A",
      rollNo: "22MIS1126",
      accessCode: "SfFuWg",
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
    }),
  });

  if (!res.ok) {
    await Log("backend", "error", "auth", `Auth request failed: ${res.status}`);
    throw new Error(`Auth failed: ${res.status}`);
  }

  const data = await res.json();
  _token = data.access_token;
  _tokenExpiry = now + Number(data.expires_in ?? 3600);
  await Log("backend", "info", "auth", "Auth token obtained");
  return _token;
}

// ─── Fetch Notifications ──────────────────────────────────────────────────────
async function fetchNotifications() {
  await Log("backend", "info", "service", "Fetching notifications from evaluation API");
  const token = await getToken();

  const res = await fetch(`${BASE_URL}/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    await Log("backend", "error", "service", `Failed to fetch notifications: ${res.status}`);
    throw new Error(`Fetch failed: ${res.status}`);
  }

  const { notifications } = await res.json();
  await Log("backend", "info", "service", `Fetched ${notifications.length} notifications`);
  return notifications;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  await Log("backend", "info", "service", "Priority Inbox service started");

  let notifications;
  try {
    notifications = await fetchNotifications();
  } catch (err) {
    await Log("backend", "fatal", "service", `Startup error: ${err.message}`);
    process.exit(1);
  }

  const TOP_N = 10;
  const top = getTopN(notifications, TOP_N);

  await Log(
    "backend",
    "info",
    "service",
    `Computed top-${TOP_N} priority notifications from ${notifications.length} total`
  );

  console.log(`\n========== Top ${TOP_N} Priority Notifications ==========\n`);
  top.forEach((n, i) => {
    console.log(
      `#${i + 1}  [${n.Type.padEnd(9)}]  ${n.Timestamp}  |  ${n.Message ?? n.ID}`
    );
  });
  console.log("\n=======================================================\n");

  await Log("backend", "info", "service", "Priority Inbox service finished successfully");
}

main().catch(async (err) => {
  await Log("backend", "fatal", "service", `Unhandled error: ${err.message}`);
  console.error(err);
  process.exit(1);
});
