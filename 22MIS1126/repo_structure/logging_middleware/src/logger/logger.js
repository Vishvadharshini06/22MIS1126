const LOG_API_URL = "http://4.224.186.213/evaluation-service/logs";
const AUTH_API_URL = "http://4.224.186.213/evaluation-service/auth";


let _credentials = null;
let _token = null;
let _tokenExpiry = null;


export function initLogger({ email, name, rollNo, accessCode, clientID, clientSecret }) {
  _credentials = { email, name, rollNo, accessCode, clientID, clientSecret };
}


async function fetchToken() {
  if (!_credentials) throw new Error("Logger not initialized. Call initLogger() first.");

  const response = await fetch(AUTH_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(_credentials),
  });

  if (!response.ok) throw new Error(`Auth failed: ${response.status}`);

  const data = await response.json();
  _token = data.access_token;
  // `expires_in` is usually the number of seconds until expiry — convert to a unix timestamp.
  const now = Math.floor(Date.now() / 1000);
  _tokenExpiry = data.expires_in ? now + Number(data.expires_in) : null;
  return _token;
}


async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  if (!_token || (_tokenExpiry && now >= _tokenExpiry - 60)) {
    await fetchToken();
  }
  return _token;
}


const VALID_STACKS = ["backend", "frontend"];
const VALID_LEVELS = ["debug", "info", "warn", "error", "fatal"];
const BACKEND_PACKAGES = ["cache", "controller", "cron_job", "db", "domain", "handler", "repository", "route", "service"];
const FRONTEND_PACKAGES = ["api", "component", "hook", "page", "state", "style"];
const SHARED_PACKAGES = ["auth", "config", "middleware", "utils"];

function validateLog(stack, level, pkg) {
  if (!VALID_STACKS.includes(stack)) throw new Error(`Invalid stack: "${stack}". Must be one of: ${VALID_STACKS.join(", ")}`);
  if (!VALID_LEVELS.includes(level)) throw new Error(`Invalid level: "${level}". Must be one of: ${VALID_LEVELS.join(", ")}`);

  const allowed =
    stack === "backend"
      ? [...BACKEND_PACKAGES, ...SHARED_PACKAGES]
      : [...FRONTEND_PACKAGES, ...SHARED_PACKAGES];

  if (!allowed.includes(pkg)) {
    throw new Error(`Invalid package "${pkg}" for stack "${stack}". Allowed: ${allowed.join(", ")}`);
  }
}

/**
 * THE MAIN LOG FUNCTION
 * Call this throughout your codebase to send logs to the evaluation server.
 *
 * @param {string} stack   - "backend" | "frontend"
 * @param {string} level   - "debug" | "info" | "warn" | "error" | "fatal"
 * @param {string} pkg     - package name (see constraints)
 * @param {string} message - descriptive log message
 */
export async function Log(stack, level, pkg, message) {
  try {
    validateLog(stack, level, pkg);
    const token = await getToken();

    const response = await fetch(LOG_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ stack, level, package: pkg, message }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error(`[Logger] Failed to send log: ${err}`);
      return null;
    }

    const data = await response.json();
    console.log(`[Logger] Log sent — ID: ${data.logID}`);
    return data;
  } catch (err) {
    console.error(`[Logger] Error: ${err.message}`);
    return null;
  }
}


export const logger = {
  debug:  (stack, pkg, msg) => Log(stack, "debug",  pkg, msg),
  info:   (stack, pkg, msg) => Log(stack, "info",   pkg, msg),
  warn:   (stack, pkg, msg) => Log(stack, "warn",   pkg, msg),
  error:  (stack, pkg, msg) => Log(stack, "error",  pkg, msg),
  fatal:  (stack, pkg, msg) => Log(stack, "fatal",  pkg, msg),
};

export default Log;
