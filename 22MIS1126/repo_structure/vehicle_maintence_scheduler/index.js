
import { initLogger, Log } from "../logging_middleware/src/logger/logger.js";
import fetch from "node-fetch";


initLogger({
  email: "vishvadhashini.a2022@vitstudent.ac.in",
  name: "Vishvadharshini A",
  rollNo: "22MIS1126",
  accessCode: "SfFuWg",
  clientID: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
});

const BASE_URL = "http://4.224.186.213/evaluation-service";
const AUTH_HEADERS = {
  "Content-Type": "application/json",
  
};


let _tokenExpiry = 0;

async function getAuthToken() {
  const now = Math.floor(Date.now() / 1000);
  if (_cachedToken && now < _tokenExpiry - 60) return _cachedToken;

  await Log("backend", "info", "service", "Fetching auth token for evaluation APIs");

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
    await Log("backend", "error", "auth", `Auth failed: ${res.status}`);
    throw new Error(`Auth failed: ${res.status}`);
  }

  const data = await res.json();
  _cachedToken = data.access_token;
  _tokenExpiry = now + Number(data.expires_in ?? 3600);
  await Log("backend", "info", "auth", "Auth token acquired successfully");
  return _cachedToken;
}


async function fetchDepots() {
  await Log("backend", "info", "service", "Fetching depot list from evaluation API");
  const token = await getAuthToken();
  const res = await fetch(`${BASE_URL}/depots`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    await Log("backend", "error", "service", `Failed to fetch depots: ${res.status}`);
    throw new Error(`Depot fetch failed: ${res.status}`);
  }

  const { depots } = await res.json();
  await Log("backend", "info", "service", `Fetched ${depots.length} depots`);
  return depots;
}

// ─── Fetch vehicles (tasks) ──────────────────────────────────────────────────
async function fetchVehicles() {
  await Log("backend", "info", "service", "Fetching vehicle task list from evaluation API");
  const token = await getAuthToken();
  const res = await fetch(`${BASE_URL}/vehicles`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    await Log("backend", "error", "service", `Failed to fetch vehicles: ${res.status}`);
    throw new Error(`Vehicle fetch failed: ${res.status}`);
  }

  const { vehicles } = await res.json();
  await Log("backend", "info", "service", `Fetched ${vehicles.length} vehicle tasks`);
  return vehicles;
}

// ─── 0/1 Knapsack (DP) ───────────────────────────────────────────────────────
// Maximise total Impact subject to total Duration ≤ capacity.
// For large inputs the duration values can be large; we use integer DP capped
// at the capacity.  Time complexity: O(n × capacity).
function knapsack(tasks, capacity) {
  const n = tasks.length;
  // dp[w] = best impact achievable using exactly w hours (or fewer)
  const dp = new Array(capacity + 1).fill(0);
  // keep[i][w] = true if task i is included in optimal solution for capacity w
  const keep = Array.from({ length: n }, () => new Uint8Array(capacity + 1));

  for (let i = 0; i < n; i++) {
    const { Duration: d, Impact: v } = tasks[i];
    // Traverse backwards to avoid using the same item twice
    for (let w = capacity; w >= d; w--) {
      if (dp[w - d] + v > dp[w]) {
        dp[w] = dp[w - d] + v;
        keep[i][w] = 1;
      }
    }
  }

  // Trace back selected tasks
  const selected = [];
  let w = capacity;
  for (let i = n - 1; i >= 0; i--) {
    if (keep[i][w]) {
      selected.push(tasks[i]);
      w -= tasks[i].Duration;
    }
  }

  return { maxImpact: dp[capacity], selected };
}

// ─── Main scheduler ──────────────────────────────────────────────────────────
async function schedule() {
  await Log("backend", "info", "service", "Vehicle Maintenance Scheduler started");

  let depots, vehicles;
  try {
    [depots, vehicles] = await Promise.all([fetchDepots(), fetchVehicles()]);
  } catch (err) {
    await Log("backend", "fatal", "service", `Startup data fetch error: ${err.message}`);
    process.exit(1);
  }

  const results = [];

  for (const depot of depots) {
    const capacity = depot.MechanicHours;
    await Log(
      "backend",
      "info",
      "service",
      `Processing Depot ${depot.ID} — budget: ${capacity} mechanic-hours`
    );

    const { maxImpact, selected } = knapsack(vehicles, capacity);

    const usedHours = selected.reduce((acc, t) => acc + t.Duration, 0);

    await Log(
      "backend",
      "info",
      "service",
      `Depot ${depot.ID}: selected ${selected.length} tasks, ` +
        `total impact = ${maxImpact}, hours used = ${usedHours}/${capacity}`
    );

    results.push({
      depotID: depot.ID,
      mechanicHoursBudget: capacity,
      hoursUsed: usedHours,
      totalImpact: maxImpact,
      selectedTasks: selected.map((t) => ({
        taskID: t.TaskID,
        duration: t.Duration,
        impact: t.Impact,
      })),
    });
  }

  await Log("backend", "info", "service", "Scheduling complete — printing results");

  // Pretty-print results (these go to stdout for screenshot capture)
  for (const r of results) {
    console.log(`\n===== Depot ${r.depotID} =====`);
    console.log(`Budget       : ${r.mechanicHoursBudget} hours`);
    console.log(`Hours Used   : ${r.hoursUsed} hours`);
    console.log(`Total Impact : ${r.totalImpact}`);
    console.log(`Tasks Selected (${r.selectedTasks.length}):`);
    r.selectedTasks.forEach((t) =>
      console.log(`  - ${t.taskID}  | Duration: ${t.duration}h | Impact: ${t.impact}`)
    );
  }

  await Log("backend", "info", "service", "Vehicle Maintenance Scheduler finished successfully");
  return results;
}

schedule().catch(async (err) => {
  await Log("backend", "fatal", "service", `Unhandled error: ${err.message}`);
  console.error(err);
  process.exit(1);
});
