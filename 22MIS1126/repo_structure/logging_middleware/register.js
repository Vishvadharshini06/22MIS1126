

const REGISTER_URL = "http://4.224.186.213/evaluation-service/register";

const myDetails = {
  email: "vishvadhashini.a2022@vitstudent.ac.in",       
  name: "Vishvadharshini A",                  
  mobileNo: "9789569139",                  
  githubUsername: "Vishvadharshini06",  
  rollNo: "22MIS1126",              
  accessCode: "SfFuWg",          
};

async function register() {
  try {
    console.log("Registering...");
    const res = await fetch(REGISTER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(myDetails),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Registration failed:", data);
      return;
    }

    console.log("\nRegistration successful! Save these values:\n");
    console.log("clientID:    ", data.clientID);
    console.log("clientSecret:", data.clientSecret);
    console.log("\nStore these safely — you CANNOT retrieve them again.");
  } catch (err) {
    console.error("Registration error:", err);
  }
}

register();
