const handleSignup = async (event) => {
  event.preventDefault();
  const name = event.target.name.value;
  const email = event.target.email.value;
  const password = event.target.password.value;

  const user = { name, email, password };
  try {
    const response = await axios.post("/api/signup", user);
    console.log(response);

    if (response.data.success) {
      localStorage.setItem("token", response.data.token);
      event.target.reset();
      window.location.href = "/chat.html";
    } else {
      alert(response.data.message);
    }
  } catch (error) {
    alert(error.response?.data?.message || "Unable to sign up");
  }
};

const handleLogin = async (event) => {
  event.preventDefault();
  const email = event.target.email.value;
  const password = event.target.password.value;

  const user = { email, password };

  try {
    const response = await axios.post("/api/login", user);
    console.log(response);

    if (response.data.success) {
      localStorage.setItem("token", response.data.token);
      event.target.reset();
      window.location.href = "/chat.html";
    } else {
      alert(response.data.message);
    }
  } catch (error) {
    console.error("Login request failed:", error);
    const message = error.response?.data?.message;
    if (message) {
      alert(message);
    } else if (error.response) {
      alert(`Login request failed (HTTP ${error.response.status}). Check the app server URL.`);
    } else {
      alert("Cannot reach the login server. Open the app through its running server and try again.");
    }
  }
};
