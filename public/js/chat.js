const messageArea = document.querySelector("#message-area");
const messageList = document.querySelector("#conversation-messages");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");
const messageError = document.querySelector("#composer-error");
const sendButton = messageForm.querySelector('button[type="submit"]');

const token = localStorage.getItem("token");
const requestConfig = {
  headers: {
    Authorization: "Bearer " + token,
  },
};

let messages = [];

const showError = (text) => {
  messageError.textContent = text;
};

const scrollToBottom = () => {
  messageArea.scrollTop = messageArea.scrollHeight;
};

const resizeInput = () => {
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + "px";
};

const formatTime = (date) => {
  return new Intl.DateTimeFormat([], {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const formatDate = (date) => {
  return new Intl.DateTimeFormat([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const makeAvatar = (name, isMine) => {
  const avatar = document.createElement("span");
  avatar.className = "avatar avatar--small";

  if (isMine) {
    avatar.classList.add("avatar--profile");
  } else {
    avatar.classList.add("avatar--mint");
  }

  avatar.setAttribute("aria-hidden", "true");

  const nameParts = name.split(" ");
  let initials = "";

  if (nameParts[0]) {
    initials += nameParts[0].charAt(0).toUpperCase();
  }
  if (nameParts[1]) {
    initials += nameParts[1].charAt(0).toUpperCase();
  }

  avatar.textContent = initials;
  return avatar;
};

const makeMessageRow = (message) => {
  const isMine = message.isMine;
  const senderName = message.senderName || "Group member";
  const messageDate = new Date(message.createdAt);

  const row = document.createElement("div");
  row.className = "message-row";
  if (isMine) {
    row.classList.add("message-row--outgoing");
  }

  const content = document.createElement("div");
  content.className = "message-content";

  const details = document.createElement("div");
  details.className = "message-meta";
  if (isMine) {
    details.classList.add("message-meta--outgoing");
  }

  const author = document.createElement("strong");
  if (isMine) {
    author.textContent = "You";
  } else {
    author.textContent = senderName;
  }

  const time = document.createElement("time");
  time.dateTime = messageDate.toISOString();
  time.textContent = formatTime(messageDate);

  if (isMine) {
    details.appendChild(time);
    details.appendChild(author);
  } else {
    details.appendChild(author);
    details.appendChild(time);
  }

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (isMine) {
    bubble.classList.add("bubble--outgoing");
  } else {
    bubble.classList.add("bubble--incoming");
  }
  bubble.textContent = message.message;

  content.appendChild(details);
  content.appendChild(bubble);

  const avatar = makeAvatar(senderName, isMine);
  if (isMine) {
    row.appendChild(content);
    row.appendChild(avatar);
  } else {
    row.appendChild(avatar);
    row.appendChild(content);
  }

  return {
    row: row,
    date: messageDate,
  };
};

const updateLatestPreview = (message) => {
  const preview = document.querySelector(
    ".chat-preview--active .chat-preview__message",
  );
  const previewTime = document.querySelector(".chat-preview--active time");

  if (preview) {
    let sender = message.senderName || "Group member";
    if (message.isMine) {
      sender = "You";
    }
    preview.textContent = sender + ": " + message.message;
  }

  if (previewTime) {
    previewTime.textContent = formatTime(new Date(message.createdAt));
  }
};

const showEmptyChat = () => {
  const emptyMessage = document.createElement("p");
  emptyMessage.className = "conversation-empty";
  emptyMessage.textContent = "No messages yet. Send the first one!";
  messageList.appendChild(emptyMessage);

  const preview = document.querySelector(
    ".chat-preview--active .chat-preview__message",
  );
  if (preview) {
    preview.textContent = "No messages yet";
  }
};

const displayMessages = () => {
  messageList.textContent = "";

  if (messages.length === 0) {
    showEmptyChat();
    return;
  }

  let lastDate = "";

  for (let i = 0; i < messages.length; i++) {
    const messageParts = makeMessageRow(messages[i]);
    const currentDate = messageParts.date.toDateString();

    if (currentDate !== lastDate) {
      const divider = document.createElement("div");
      divider.className = "date-divider";

      const dateLabel = document.createElement("span");
      dateLabel.textContent = formatDate(messageParts.date);

      divider.appendChild(dateLabel);
      messageList.appendChild(divider);
      lastDate = currentDate;
    }

    messageList.appendChild(messageParts.row);
  }

  updateLatestPreview(messages[messages.length - 1]);
};

const handleError = (error) => {
  console.error("Chat request failed:", error);

  if (error.response && error.response.status === 401) {
    localStorage.removeItem("token");
    window.location.replace("/");
    return;
  }

  if (
    error.response &&
    error.response.data &&
    error.response.data.message
  ) {
    showError(error.response.data.message);
  } else if (error.message) {
    showError(error.message);
  } else {
    showError("Unable to connect to the chat server.");
  }
};

const loadMessages = async () => {
  try {
    const response = await axios.get("/api/messages", requestConfig);
    messages = response.data.data;
    displayMessages();
    scrollToBottom();
  } catch (error) {
    handleError(error);
  }
};

messageInput.addEventListener("input", resizeInput);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    messageForm.requestSubmit();
  }
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const messageText = messageInput.value.trim();

  if (messageText === "") {
    messageInput.focus();
    return;
  }

  sendButton.disabled = true;
  showError("");

  try {
    const response = await axios.post(
      "/api/messages",
      { message: messageText },
      requestConfig,
    );

    messages.push(response.data.data);
    displayMessages();
    messageInput.value = "";
    resizeInput();
    messageInput.focus();
    scrollToBottom();
  } catch (error) {
    handleError(error);
  } finally {
    sendButton.disabled = false;
  }
});

loadMessages();
