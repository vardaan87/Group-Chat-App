const messageArea = document.querySelector("#message-area");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");

const scrollToLatest = () => {
  messageArea.scrollTop = messageArea.scrollHeight;
};

const resizeInput = () => {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
};

const formatTime = (date) =>
  new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" }).format(date);

messageInput.addEventListener("input", resizeInput);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    messageForm.requestSubmit();
  }
});

messageForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();

  if (!text) {
    messageInput.focus();
    return;
  }

  const row = document.createElement("div");
  row.className = "message-row message-row--outgoing";

  const content = document.createElement("div");
  content.className = "message-content";

  const meta = document.createElement("div");
  meta.className = "message-meta message-meta--outgoing";

  const time = document.createElement("time");
  time.dateTime = new Date().toISOString();
  time.textContent = formatTime(new Date());

  const author = document.createElement("strong");
  author.textContent = "You";
  meta.append(time, author);

  const bubble = document.createElement("div");
  bubble.className = "bubble bubble--outgoing";
  bubble.textContent = text;

  const avatar = document.createElement("span");
  avatar.className = "avatar avatar--small avatar--profile";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = "S";

  content.append(meta, bubble);
  row.append(content, avatar);
  messageArea.append(row);
  messageInput.value = "";
  resizeInput();
  messageInput.focus();
  scrollToLatest();
});

requestAnimationFrame(scrollToLatest);
