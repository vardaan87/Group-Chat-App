const messageArea = document.querySelector("#message-area");
const messageList = document.querySelector("#conversation-messages");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");
const messageError = document.querySelector("#composer-error");
const sendButton = messageForm.querySelector('button[type="submit"]');
const groupChatLink = document.querySelector("#group-chat-link");
const groupUnreadDot = document.querySelector("#group-unread-dot");
const directConversationList = document.querySelector("#direct-conversation-list");
const newChatButton = document.querySelector("#new-chat-button");
const newChatDialog = document.querySelector("#new-chat-dialog");
const closeNewChatButton = document.querySelector("#close-new-chat");
const userSearch = document.querySelector("#user-search");
const userSearchStatus = document.querySelector("#user-search-status");
const userResults = document.querySelector("#user-results");
const conversationTitle = document.querySelector("#conversation-title");
const conversationSubtitle = document.querySelector("#conversation-subtitle");
const conversationAvatar = document.querySelector("#conversation-avatar");
const conversationIntro = document.querySelector("#conversation-intro");
const conversationIntroTitle = document.querySelector(
  "#conversation-intro-title",
);
const conversationIntroDescription = document.querySelector(
  "#conversation-intro-description",
);
const memberStack = document.querySelector("#member-stack");
const conversationSection = document.querySelector("#conversation");
const conversationSearch = document.querySelector(
  '.search input[aria-label="Search conversations"]',
);

const token = localStorage.getItem("token");
const requestConfig = {
  headers: {
    Authorization: "Bearer " + token,
  },
};

let messages = [];
let conversations = [];
let availableUsers = [];
let activeConversationId = null;
const unreadConversationKeys = new Set();
let unreadStateVersion = 0;
let chatSocket;
let reconnectDelay = 1000;
let reconnectTimer;
let hasAuthenticatedChatSocket = false;

const showError = (text) => {
  messageError.textContent = text;
};

const getUnreadKey = (conversationId) =>
  conversationId === null ? "group" : String(conversationId);

const renderUnreadIndicators = () => {
  groupUnreadDot.hidden = !unreadConversationKeys.has("group");
  for (const link of directConversationList.querySelectorAll(
    "[data-conversation-id]",
  )) {
    const dot = link.querySelector(".unread-dot");
    if (dot) {
      dot.hidden = !unreadConversationKeys.has(link.dataset.conversationId);
    }
  }
};

const setUnreadIndicator = (conversationId, unread) => {
  const key = getUnreadKey(conversationId);
  if (unread) {
    unreadConversationKeys.add(key);
  } else {
    unreadConversationKeys.delete(key);
  }
  unreadStateVersion++;
  renderUnreadIndicators();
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

const makeInitials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

const renderConversations = () => {
  directConversationList.textContent = "";

  for (const conversation of conversations) {
    const link = document.createElement("a");
    link.className = "chat-preview";
    link.href = "#conversation";
    link.dataset.conversationId = String(conversation.id);
    if (conversation.id === activeConversationId) {
      link.classList.add("chat-preview--active");
      link.setAttribute("aria-current", "page");
    }

    const avatar = document.createElement("span");
    avatar.className = "avatar avatar--lilac";
    avatar.textContent = makeInitials(conversation.otherUser.name);

    const copy = document.createElement("span");
    copy.className = "chat-preview__copy";

    const titleLine = document.createElement("span");
    titleLine.className = "chat-preview__line";

    const name = document.createElement("strong");
    name.textContent = conversation.otherUser.name;
    const unreadDot = document.createElement("span");
    unreadDot.className = "unread-dot";
    unreadDot.setAttribute("role", "img");
    unreadDot.setAttribute("aria-label", "Unread messages");
    unreadDot.hidden = !unreadConversationKeys.has(String(conversation.id));
    const time = document.createElement("time");
    if (conversation.updatedAt) {
      time.textContent = formatTime(new Date(conversation.updatedAt));
    }
    titleLine.append(name, unreadDot, time);

    const messageLine = document.createElement("span");
    messageLine.className = "chat-preview__line chat-preview__message";
    if (conversation.lastMessage) {
      const sender = conversation.lastMessage.isMine
        ? "You"
        : conversation.lastMessage.senderName;
      messageLine.textContent =
        (sender ? sender + ": " : "") + conversation.lastMessage.message;
    } else {
      messageLine.textContent = "Start a conversation";
    }

    copy.append(titleLine, messageLine);
    link.append(avatar, copy);
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openConversation(conversation);
    });
    directConversationList.appendChild(link);
  }

  renderUnreadIndicators();
};

const updateLatestPreview = (message) => {
  const conversationId = message.conversationId ?? null;
  const previewLink =
    conversationId === null
      ? groupChatLink
      : Array.from(
          directConversationList.querySelectorAll("[data-conversation-id]"),
        ).find(
          (link) => link.dataset.conversationId === String(conversationId),
        );
  const preview = previewLink?.querySelector(".chat-preview__message");
  const previewTime = previewLink?.querySelector("time");

  if (!previewLink) {
    return;
  }

  if (preview) {
    const sender = message.isMine
      ? "You"
      : message.senderName || "Group member";
    preview.textContent = sender + ": " + message.message;
  }

  if (previewTime) {
    previewTime.textContent = formatTime(new Date(message.createdAt));
  }

  if (conversationId !== null) {
    const conversation = conversations.find(
      (item) => item.id === conversationId,
    );
    if (conversation) {
      conversation.lastMessage = message;
      conversation.updatedAt = message.createdAt;
      conversations.sort(
        (first, second) =>
          new Date(second.updatedAt).getTime() -
          new Date(first.updatedAt).getTime(),
      );
      renderConversations();
    }
  }
};

const showEmptyChat = () => {
  const emptyMessage = document.createElement("p");
  emptyMessage.className = "conversation-empty";
  emptyMessage.textContent =
    activeConversationId === null
      ? "No messages yet. Send the first one!"
      : "No messages yet. Send a private message!";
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

const mergeMessages = (incomingMessages) => {
  const messagesById = new Map(messages.map((message) => [message.id, message]));
  for (const message of incomingMessages) {
    messagesById.set(message.id, message);
  }

  messages = Array.from(messagesById.values()).sort((first, second) => {
    const dateDifference =
      new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime();
    return dateDifference || first.id - second.id;
  });
  displayMessages();
  scrollToBottom();
};

const handleError = (error, target = messageError) => {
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
    target.textContent = error.response.data.message;
  } else if (error.message) {
    target.textContent = error.message;
  } else {
    target.textContent = "Unable to connect to the chat server.";
  }
};

const loadMessages = async () => {
  const requestedConversationId = activeConversationId;
  const endpoint =
    requestedConversationId === null
      ? "/api/messages"
      : `/api/conversations/${requestedConversationId}/messages`;

  try {
    const response = await axios.get(endpoint, requestConfig);
    if (requestedConversationId !== activeConversationId) {
      return;
    }

    mergeMessages(response.data.data);
    await markConversationRead(requestedConversationId);
  } catch (error) {
    handleError(error);
  }
};

const loadConversations = async () => {
  try {
    const response = await axios.get("/api/conversations", requestConfig);
    conversations = response.data.data;
    renderConversations();
  } catch (error) {
    handleError(error);
  }
};

const loadUnreadConversations = async () => {
  const requestVersion = unreadStateVersion;
  try {
    const response = await axios.get("/api/unread", requestConfig);
    if (requestVersion !== unreadStateVersion) {
      return;
    }

    unreadConversationKeys.clear();
    if (response.data.data.group) {
      unreadConversationKeys.add("group");
    }
    for (const conversationId of response.data.data.conversationIds) {
      unreadConversationKeys.add(String(conversationId));
    }
    unreadStateVersion++;
    renderUnreadIndicators();
  } catch (error) {
    handleError(error);
  }
};

const markConversationRead = async (conversationId) => {
  setUnreadIndicator(conversationId, false);
  try {
    await axios.post(
      "/api/read-state",
      { conversationId },
      requestConfig,
    );
    setUnreadIndicator(conversationId, false);
  } catch (error) {
    handleError(error);
    loadUnreadConversations();
  }
};

const openConversation = (conversation) => {
  activeConversationId = conversation ? conversation.id : null;
  setUnreadIndicator(activeConversationId, false);
  groupChatLink.classList.toggle("chat-preview--active", !conversation);
  if (conversation) {
    groupChatLink.removeAttribute("aria-current");
    conversationTitle.textContent = conversation.otherUser.name;
    conversationSubtitle.textContent = "Private one-to-one conversation";
    conversationAvatar.className = "avatar avatar--lilac avatar--header";
    conversationAvatar.textContent = makeInitials(conversation.otherUser.name);
    conversationIntro.hidden = true;
    conversationSection.setAttribute(
      "aria-label",
      `Private conversation with ${conversation.otherUser.name}`,
    );
  } else {
    groupChatLink.setAttribute("aria-current", "page");
    conversationTitle.textContent = "The Sunday Club";
    conversationSubtitle.textContent = "Group conversation";
    conversationAvatar.className =
      "avatar avatar--group avatar--peach avatar--header";
    conversationAvatar.textContent = "";
    const groupIcon = document.createElement("i");
    groupIcon.className = "ri-group-line";
    groupIcon.setAttribute("aria-hidden", "true");
    conversationAvatar.appendChild(groupIcon);
    conversationIntro.hidden = false;
    conversationIntroTitle.textContent = "Good things happen here.";
    conversationIntroDescription.textContent =
      "A little corner of the internet for your favorite people.";
    memberStack.hidden = false;
    conversationSection.setAttribute(
      "aria-label",
      "The Sunday Club conversation",
    );
  }

  if (conversation) {
    conversationIntroTitle.textContent =
      `Your conversation with ${conversation.otherUser.name}`;
    conversationIntroDescription.textContent =
      "Messages here are only visible to the two of you.";
    memberStack.hidden = true;
  }

  renderConversations();
  messages = [];
  displayMessages();
  loadMessages();
};

const renderUserResults = () => {
  const searchTerm = userSearch.value.trim().toLocaleLowerCase();
  const matches = availableUsers.filter((user) =>
    user.name.toLocaleLowerCase().includes(searchTerm),
  );
  userResults.textContent = "";

  if (matches.length === 0) {
    userSearchStatus.textContent = availableUsers.length
      ? "No users match your search."
      : "No other registered users yet.";
    return;
  }

  userSearchStatus.textContent = "";
  for (const user of matches) {
    const button = document.createElement("button");
    button.className = "user-result";
    button.type = "button";

    const avatar = document.createElement("span");
    avatar.className = "user-result__avatar";
    avatar.textContent = makeInitials(user.name);

    const copy = document.createElement("span");
    copy.className = "user-result__copy";
    const name = document.createElement("strong");
    name.textContent = user.name;
    const action = document.createElement("span");
    action.textContent = "Start a private conversation";
    copy.append(name, action);
    button.append(avatar, copy);
    button.addEventListener("click", () => startConversation(user));
    userResults.appendChild(button);
  }
};

const openNewChatDialog = async () => {
  newChatDialog.showModal();
  userSearch.value = "";
  userResults.textContent = "";
  userSearchStatus.textContent = "Loading users...";

  try {
    const response = await axios.get("/api/users", requestConfig);
    availableUsers = response.data.data;
    renderUserResults();
    userSearch.focus();
  } catch (error) {
    handleError(error, userSearchStatus);
  }
};

const startConversation = async (user) => {
  try {
    const response = await axios.post(
      "/api/conversations",
      { userId: user.id },
      requestConfig,
    );
    const conversation = response.data.data;
    const existingIndex = conversations.findIndex(
      (item) => item.id === conversation.id,
    );
    if (existingIndex === -1) {
      conversations.unshift(conversation);
    } else {
      conversations[existingIndex] = conversation;
    }

    conversations.sort(
      (first, second) =>
        new Date(second.updatedAt).getTime() -
        new Date(first.updatedAt).getTime(),
    );
    newChatDialog.close();
    openConversation(conversation);
  } catch (error) {
    handleError(error, userSearchStatus);
  }
};

const connectChatSocket = () => {
  if (!token) {
    return;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const connection = new WebSocket(
    protocol + "//" + window.location.host + "/ws/chat",
  );
  chatSocket = connection;

  connection.addEventListener("open", () => {
    connection.send(JSON.stringify({ type: "authenticate", token }));
  });

  connection.addEventListener("message", (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch (error) {
      console.error("Invalid chat WebSocket response:", error);
      return;
    }

    if (payload.type === "authenticated") {
      reconnectDelay = 1000;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      if (hasAuthenticatedChatSocket) {
        loadMessages();
        loadConversations();
      }
      loadUnreadConversations();
      hasAuthenticatedChatSocket = true;
    } else if (payload.type === "message" && payload.data) {
      const message = payload.data;
      if (
        message.conversationId !== null &&
        !conversations.some(
          (conversation) => conversation.id === message.conversationId,
        )
      ) {
        loadConversations().then(() => updateLatestPreview(message));
      } else {
        updateLatestPreview(message);
      }

      if (message.conversationId === activeConversationId) {
        mergeMessages([message]);
        if (!message.isMine) {
          markConversationRead(activeConversationId);
        }
      } else if (!message.isMine) {
        setUnreadIndicator(message.conversationId, true);
      }
    } else if (payload.type === "error") {
      showError(payload.message);
    }
  });

  connection.addEventListener("close", (event) => {
    if (chatSocket !== connection) {
      return;
    }

    if (event.code === 1008) {
      localStorage.removeItem("token");
      window.location.replace("/");
      return;
    }

    reconnectTimer = setTimeout(connectChatSocket, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 30000);
  });

  connection.addEventListener("error", () => {
    console.error("Chat WebSocket connection failed");
  });
};

messageInput.addEventListener("input", resizeInput);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    messageForm.requestSubmit();
  }
});

groupChatLink.addEventListener("click", (event) => {
  event.preventDefault();
  openConversation(null);
});

newChatButton.addEventListener("click", openNewChatDialog);
closeNewChatButton.addEventListener("click", () => newChatDialog.close());
userSearch.addEventListener("input", renderUserResults);

conversationSearch.addEventListener("input", () => {
  const searchTerm = conversationSearch.value.trim().toLocaleLowerCase();
  for (const link of document.querySelectorAll(".chat-preview")) {
    link.hidden = !link.textContent.toLocaleLowerCase().includes(searchTerm);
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
    const conversationId = activeConversationId;
    const endpoint =
      conversationId === null
        ? "/api/messages"
        : `/api/conversations/${conversationId}/messages`;
    const response = await axios.post(
      endpoint,
      { message: messageText },
      requestConfig,
    );

    updateLatestPreview(response.data.data);
    if (conversationId === activeConversationId) {
      mergeMessages([response.data.data]);
    }
    messageInput.value = "";
    resizeInput();
    messageInput.focus();
  } catch (error) {
    handleError(error);
  } finally {
    sendButton.disabled = false;
  }
});

loadConversations();
loadMessages();
loadUnreadConversations();
connectChatSocket();
