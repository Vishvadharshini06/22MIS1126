# Afford Med — Logging Middleware (React)

## Folder Structure
```
src/
├── logger/
│   └── logger.js          ← THE MIDDLEWARE (main deliverable)
├── components/
│   └── LoggerDashboard.jsx ← Demo UI
└── App.jsx                 ← Entry point
register.js                 ← One-time registration script
```

---

## Setup Steps

### 1. Register (one-time)
Fill in your details in `register.js`, then run:
```bash
node register.js
```
Save the `clientID` and `clientSecret` printed — **you cannot get them again.**

### 2. Fill in credentials in App.jsx
```js
const MY_CREDENTIALS = {
  email: "your_email@college.edu",
  name: "Your Name",
  rollNo: "your_roll_no",
  accessCode: "your_access_code",
  clientID: "from_registration",
  clientSecret: "from_registration",
};
```

### 3. Run the React app
```bash
npm install
npm run dev
```

---

## Using the Logger in Your Code

```js
import { Log, logger } from "./logger/logger";

// Full function
await Log("frontend", "info", "component", "UserCard rendered");
await Log("backend",  "error", "db",       "Query timeout");

// Shorthand wrappers
await logger.info("frontend", "page", "Dashboard loaded");
await logger.fatal("backend", "service", "Payment service down");
```

---

## Valid Values

| Field | Values |
|-------|--------|
| stack | `backend`, `frontend` |
| level | `debug`, `info`, `warn`, `error`, `fatal` |
| package (backend) | `cache`, `controller`, `cron_job`, `db`, `domain`, `handler`, `repository`, `route`, `service` |
| package (frontend) | `api`, `component`, `hook`, `page`, `state`, `style` |
| package (both) | `auth`, `config`, `middleware`, `utils` |
