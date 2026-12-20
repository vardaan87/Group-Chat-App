const forgotPassword = async (event) => {
  event.preventDefault();

  const form = event.target;
  const email = form.email.value.trim();
  const message = form.querySelector("#message");
  const submitBtn = form.querySelector('button[type="submit"]');

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending...";

    const { data } = await axios.post("/api/resetpass", {
      email,
    });

    if (data.success) {
      sessionStorage.setItem("resetEmail", email);
      window.location.href = "verify-otp.html";
    } else {
      message.textContent = data.message || "Unable to send an OTP.";
    }
  } catch (error) {
    message.textContent =
      error.response?.data?.message ||
      "Unable to send an OTP. Please try again.";
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Send OTP";
  }
};

const verifyOTP = async (event) => {
  event.preventDefault();

  const form = event.target;
  const otp = form.otp.value.trim();
  const email = sessionStorage.getItem("resetEmail");

  const message = form.querySelector("#message");
  const verifyBtn = form.querySelector('button[type="submit"]');

  if (!email) {
    window.location.href = "forgot-password.html";
    return;
  }

  try {
    verifyBtn.disabled = true;
    verifyBtn.textContent = "Verifying...";

    const { data } = await axios.post("/api/verify-otp", {
      email,
      otp,
    });

    if (data.success) {
      sessionStorage.setItem("resetToken", data.resetToken);

      window.location.href = "reset-password.html";
    } else {
      message.textContent = data.message;
    }
  } catch (error) {
    message.textContent =
      error.response?.data?.message ||
      "Something went wrong. Please try again.";
  } finally {
    verifyBtn.disabled = false;
    verifyBtn.textContent = "Verify OTP";
  }
};

const resetPassword = async (event) => {
  event.preventDefault();

  const form = event.target;

  const newPassword = form.newPassword.value;
  const confirmPassword = form.confirmPassword.value;

  const resetToken = sessionStorage.getItem("resetToken");

  const message = form.querySelector("#message");
  const submitBtn = form.querySelector('button[type="submit"]');

  if (!resetToken) {
    message.textContent = "Session expired. Please verify your OTP again.";
    return;
  }

  if (newPassword !== confirmPassword) {
    message.textContent = "Passwords do not match.";
    return;
  }

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = "Updating Password...";

    const { data } = await axios.post("/api/reset-password", {
      resetToken,
      newPassword,
      confirmPassword,
    });

    if (data.success) {
      sessionStorage.removeItem("resetToken");
      sessionStorage.removeItem("resetEmail");

      alert("Password reset successfully!");

      window.location.href = "index.html";
    } else {
      message.textContent = data.message;
    }
  } catch (error) {
    message.textContent =
      error.response?.data?.message ||
      "Something went wrong. Please try again.";
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Reset Password";
  }
};
