// ============================================================
// App.jsx — Main App with Logger Initialized
// ============================================================

import { useEffect } from "react";
import { initLogger } from "./logger/logger";
import LoggerDashboard from "./components/LoggerDashboard";

// ⚠️  FILL IN YOUR OWN VALUES FROM REGISTRATION
const MY_CREDENTIALS = {
  email: "your_email@college.edu",
  name: "Your Name",
  rollNo: "your_roll_no",
  accessCode: "your_access_code",
  clientID: "your_client_id",           // from registration response
  clientSecret: "your_client_secret",   // from registration response
};

export default function App() {
  useEffect(() => {
    // Initialize logger once at app startup
    initLogger(MY_CREDENTIALS);
  }, []);

  return <LoggerDashboard />;
}
