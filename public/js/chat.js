const messageArea = document.querySelector("#message-area");
const messageList = document.querySelector("#conversation-messages");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");
const messageError = document.querySelector("#composer-error");
const sendButton = messageForm.querySelector('button[type="submit"]');
const mediaButton = document.querySelector("#media-button");
const mediaInput = document.querySelector("#media-input");
const attachmentMenu = document.querySelector("#attachment-menu");
const mediaUploadProgress = document.querySelector("#media-upload-progress");
const mediaUploadStatus = document.querySelector("#media-upload-status");
const mediaUploadBar = document.querySelector("#media-upload-bar");
const emojiButton = document.querySelector("#emoji-button");
const emojiPicker = document.querySelector("#emoji-picker");
const emojiPickerElement = emojiPicker.querySelector("emoji-picker");
const groupChatLink = document.querySelector("#group-chat-link");
const groupUnreadDot = document.querySelector("#group-unread-dot");
const directConversationList = document.querySelector("#direct-conversation-list");
const groupConversationList = document.querySelector("#group-conversation-list");
const newChatButton = document.querySelector("#new-chat-button");
const newChatDialog = document.querySelector("#new-chat-dialog");
const closeNewChatButton = document.querySelector("#close-new-chat");
const userSearch = document.querySelector("#user-search");
const userSearchStatus = document.querySelector("#user-search-status");
const userResults = document.querySelector("#user-results");
const newChatTitle = document.querySelector("#new-chat-title");
const newChatDescription = newChatTitle.parentElement.querySelector("p");
const createGroupButton = document.querySelector("#create-group-button");
const groupCreateForm = document.querySelector("#group-create-form");
const groupNameInput = document.querySelector("#group-name");
const groupNameLabel = document.querySelector(".group-create-form__name");
const groupSubmitButton = groupCreateForm.querySelector('button[type="submit"]');
const groupMenu = document.querySelector("#group-menu");
const groupMenuTrigger = document.querySelector("#group-menu-trigger");
const groupMenuPanel = document.querySelector("#group-menu-panel");
const addGroupPeopleButton = document.querySelector("#add-group-people-button");
const leaveGroupButton = document.querySelector("#leave-group-button");
const conversationTitle = document.querySelector("#conversation-title");
const conversationSubtitle = document.querySelector("#conversation-subtitle");
const conversationAvatar = document.querySelector("#conversation-avatar");
const membersDialog = document.querySelector("#members-dialog");
const closeMembersDialog = document.querySelector("#close-members-dialog");
const membersDialogTitle = document.querySelector("#members-dialog-title");
const membersDialogSubtitle = document.querySelector("#members-dialog-subtitle");
const membersDialogStatus = document.querySelector("#members-dialog-status");
const membersList = document.querySelector("#members-list");
const deleteGroupButton = document.querySelector("#delete-group-button");
const conversationIntro = document.querySelector("#conversation-intro");
const conversationIntroTitle = document.querySelector(
  "#conversation-intro-title",
);
const conversationIntroDescription = document.querySelector(
  "#conversation-intro-description",
);
const memberStack = document.querySelector("#member-stack");
const chatApp = document.querySelector(".chat-app");
const conversationSection = document.querySelector("#conversation");
const conversationEmptyState = document.querySelector(
  "#conversation-empty-state",
);
const profilePage = document.querySelector("#profile-page");
const profileMenuTrigger = document.querySelector("#profile-menu-trigger");
const profileMenu = document.querySelector("#profile-menu");
const mobileChatsTrigger = document.querySelector("#mobile-chats-trigger");
const mobileProfileTrigger = document.querySelector("#mobile-profile-trigger");
const backToChatButton = document.querySelector("#back-to-chat");
const sidebarName = document.querySelector("#sidebar-name");
const sidebarAvatar = document.querySelector("#sidebar-avatar");
const profileNameForm = document.querySelector("#profile-name-form");
const profileNameInput = document.querySelector("#profile-name");
const profileEmailInput = document.querySelector("#profile-email");
const newEmailInput = document.querySelector("#new-email");
const emailRequestForm = document.querySelector("#email-request-form");
const emailVerifyForm = document.querySelector("#email-verify-form");
const emailOtpInput = document.querySelector("#email-otp");
const passwordForm = document.querySelector("#password-form");
const nameStatus = document.querySelector("#name-status");
const emailStatus = document.querySelector("#email-status");
const passwordStatus = document.querySelector("#password-status");
const appNotice = document.querySelector("#app-notice");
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
let groups = [];
const unreadGroupIds = new Set();
const selectedGroupMemberIds = new Set();
let groupSelectionMode = false;
let addPeopleMode = false;
let activeConversationId = null;
let activeGroupId = null;
let hasActiveConversation = false;
const unreadConversationKeys = new Set();
let unreadStateVersion = 0;
let chatSocket;
let currentUserId;
let latestGroupMessageId = null;
let hasAuthenticatedChatSocket = false;
let pendingEmail = "";
let appNoticeTimer;

const showError = (text) => {
  messageError.textContent = text;
};

const setProfileStatus = (element, text, isError = false) => {
  element.textContent = text;
  element.classList.toggle("profile-status--error", isError);
};

const showProfileError = (error, target, fallback) => {
  if (error.response?.status === 401) {
    handleError(error);
    return;
  }

  console.error("Profile request failed:", error);
  setProfileStatus(
    target,
    error.response?.data?.message || error.message || fallback,
    true,
  );
};

const showAppNotice = (message) => {
  window.clearTimeout(appNoticeTimer);
  appNotice.textContent = message;
  appNotice.hidden = false;
  appNoticeTimer = window.setTimeout(() => {
    appNotice.hidden = true;
  }, 3500);
};

const updateProfileDisplay = (profile) => {
  sidebarName.textContent = profile.name;
  sidebarAvatar.textContent = makeInitials(profile.name) || "?";
  profileNameInput.value = profile.name;
  profileEmailInput.value = profile.email;
};

const loadProfile = async () => {
  try {
    const response = await axios.get("/api/profile", requestConfig);
    updateProfileDisplay(response.data.data);
  } catch (error) {
    showProfileError(error, nameStatus, "Unable to load your profile.");
  }
};

const setProfileMenuOpen = (isOpen) => {
  profileMenu.hidden = !isOpen;
  profileMenuTrigger.setAttribute("aria-expanded", String(isOpen));
};

const openProfilePage = async () => {
  setProfileMenuOpen(false);
  chatApp.classList.remove("chat-app--no-selection", "chat-app--mobile-chats");
  chatApp.classList.add("chat-app--profile-open");
  conversationSection.hidden = true;
  conversationEmptyState.hidden = true;
  profilePage.hidden = false;
  setProfileStatus(nameStatus, "");
  setProfileStatus(emailStatus, "");
  setProfileStatus(passwordStatus, "");
  await loadProfile();
  profileNameInput.focus();
};

const closeProfilePage = () => {
  chatApp.classList.remove("chat-app--profile-open");
  chatApp.classList.toggle("chat-app--no-selection", !hasActiveConversation);
  profilePage.hidden = true;
  conversationSection.hidden = !hasActiveConversation;
  conversationEmptyState.hidden = hasActiveConversation;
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
  if (message.media) {
    bubble.classList.add("bubble--media");
    if (message.message) {
      const caption = document.createElement("p");
      caption.className = "media-caption";
      caption.textContent = message.message;
      bubble.appendChild(caption);
    }

    const attachment = document.createElement("div");
    attachment.className = "media-attachment";
    if (message.media.contentType.startsWith("image/")) {
      const link = document.createElement("a");
      link.href = message.media.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", `Open ${message.media.name}`);
      const image = document.createElement("img");
      image.className = "message-media-image";
      image.src = message.media.url;
      image.alt = message.media.name;
      image.loading = "lazy";
      image.decoding = "async";
      link.appendChild(image);
      attachment.appendChild(link);
    } else if (message.media.contentType.startsWith("video/")) {
      const video = document.createElement("video");
      video.className = "message-media-video";
      video.controls = true;
      video.preload = "metadata";
      video.setAttribute("aria-label", message.media.name);
      const source = document.createElement("source");
      source.src = message.media.url;
      source.type = message.media.contentType;
      video.appendChild(source);
      attachment.appendChild(video);
    } else {
      const link = document.createElement("a");
      link.className = "message-media-file";
      link.href = message.media.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = message.media.name;
      attachment.appendChild(link);
    }

    if (isMine) {
      attachment.tabIndex = -1;
      const actions = document.createElement("div");
      actions.className = "media-actions";

      const menu = document.createElement("div");
      menu.className = "media-actions__menu";
      menu.setAttribute("role", "menu");
      menu.hidden = true;
      const deleteButton = document.createElement("button");
      deleteButton.className = "media-actions__delete";
      deleteButton.type = "button";
      deleteButton.setAttribute("role", "menuitem");
      deleteButton.setAttribute(
        "aria-label",
        `Remove ${message.media.name} from chat`,
      );
      const deleteIcon = document.createElement("i");
      deleteIcon.className = "ri-delete-bin-line";
      deleteIcon.setAttribute("aria-hidden", "true");
      const deleteLabel = document.createElement("span");
      deleteLabel.textContent = "Delete from chat";
      deleteButton.append(deleteIcon, deleteLabel);
      deleteButton.addEventListener("click", () =>
        deleteMediaMessage(message, deleteButton),
      );
      attachment.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        closeMediaActionMenus();
        positionMediaActionMenu(menu, event.clientX, event.clientY);
        deleteButton.focus({ preventScroll: true });
      });
      actions.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !menu.hidden) {
          menu.hidden = true;
          attachment.focus({ preventScroll: true });
        }
      });
      menu.appendChild(deleteButton);
      actions.appendChild(menu);
      attachment.appendChild(actions);
    }
    bubble.appendChild(attachment);
  } else {
    bubble.textContent = message.message;
  }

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

const renderGroups = () => {
  groupConversationList.textContent = "";
  for (const group of groups) {
    const link = document.createElement("a");
    link.className = "chat-preview";
    link.href = "#conversation";
    link.dataset.groupId = String(group.id);
    if (group.id === activeGroupId) link.classList.add("chat-preview--active");
    const avatar = document.createElement("span");
    avatar.className = "avatar avatar--group avatar--peach";
    avatar.innerHTML = '<i class="ri-group-line" aria-hidden="true"></i>';
    const copy = document.createElement("span");
    copy.className = "chat-preview__copy";
    const titleLine = document.createElement("span");
    titleLine.className = "chat-preview__line";
    const title = document.createElement("strong");
    title.textContent = group.name;
    const unreadDot = document.createElement("span");
    unreadDot.className = "unread-dot";
    unreadDot.setAttribute("role", "img");
    unreadDot.setAttribute("aria-label", "Unread messages");
    unreadDot.hidden = !unreadGroupIds.has(group.id);
    const time = document.createElement("time");
    if (group.updatedAt) time.textContent = formatTime(new Date(group.updatedAt));
    titleLine.append(title, unreadDot, time);
    const subtitle = document.createElement("span");
    subtitle.className = "chat-preview__line chat-preview__message";
    if (group.lastMessage) {
      const sender = group.lastMessage.isMine
        ? "You"
        : group.lastMessage.senderName || "Group member";
      const previewText = group.lastMessage.media
        ? `Attachment: ${group.lastMessage.media.name}`
        : group.lastMessage.message;
      subtitle.textContent = `${sender}: ${previewText}`;
    } else {
      subtitle.textContent = "Group chat";
    }
    copy.append(titleLine, subtitle);
    link.append(avatar, copy);
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openGroup(group);
    });
    groupConversationList.appendChild(link);
  }
};

const upsertGroup = (group) => {
  const index = groups.findIndex((item) => item.id === group.id);
  if (index === -1) groups.unshift(group);
  else groups[index] = { ...groups[index], ...group };
  renderGroups();
};

const loadGroups = async () => {
  try {
    const response = await axios.get("/api/groups", requestConfig);
    const loadedGroups = response.data.data;
    const loadedGroupIds = new Set(loadedGroups.map((group) => group.id));
    groups = [
      ...groups.filter((group) => !loadedGroupIds.has(group.id)),
      ...loadedGroups,
    ];
    renderGroups();
    if (chatSocket?.connected) groups.forEach((group) => chatSocket.emit("group:join", { groupId: group.id }));
  } catch (error) {
    handleError(error);
  }
};

const updateLatestPreview = (message) => {
  const conversationId = message.conversationId ?? null;
  if (conversationId === null && message.groupId === undefined) {
    latestGroupMessageId = message.id;
  }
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
    const previewText = message.media
      ? `Attachment: ${message.media.name}`
      : message.message;
    preview.textContent = sender + ": " + previewText;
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

  const latestMessage = messages[messages.length - 1];
  if (latestMessage.groupId === undefined) {
    updateLatestPreview(latestMessage);
  }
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

const deleteMediaMessage = async (message, button) => {
  if (
    !window.confirm(
      "Remove this attachment from chat history? The file will remain in S3.",
    )
  ) {
    return;
  }

  const payload = { messageId: message.id };
  if (message.groupId !== undefined) {
    payload.groupId = message.groupId;
  } else if (message.conversationId !== null) {
    payload.conversationId = message.conversationId;
  }

  button.disabled = true;
  try {
    const response = await axios.delete("/api/media", {
      ...requestConfig,
      data: payload,
    });
    removeDeletedMediaMessage(response.data.data);
  } catch (error) {
    handleError(error);
    button.disabled = false;
  }
};

const loadMessages = async () => {
  if (!hasActiveConversation) {
    return;
  }

  const requestedGroupId = activeGroupId;
  const requestedConversationId = activeConversationId;
  const endpoint =
    requestedGroupId !== null
      ? `/api/groups/${requestedGroupId}/messages`
      : requestedConversationId === null
      ? "/api/messages"
      : `/api/conversations/${requestedConversationId}/messages`;

  try {
    const response = await axios.get(endpoint, requestConfig);
    if (requestedConversationId !== activeConversationId || requestedGroupId !== activeGroupId) {
      return;
    }

    mergeMessages(response.data.data);
    if (requestedGroupId === null) await markConversationRead(requestedConversationId);
  } catch (error) {
    handleError(error);
  }
};

const loadConversations = async () => {
  try {
    const response = await axios.get("/api/conversations", requestConfig);
    conversations = response.data.data;
    renderConversations();
    joinLoadedPersonalRooms();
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
  if (membersDialog.open) membersDialog.close();
  if (activeGroupId !== null) chatSocket?.emit("group:leave", { groupId: activeGroupId });
  const previousConversationId = activeConversationId;
  if (previousConversationId !== null && previousConversationId !== conversation?.id) {
    leavePersonalRoom(previousConversationId);
  }
  chatApp.classList.remove(
    "chat-app--no-selection",
    "chat-app--mobile-chats",
    "chat-app--profile-open",
  );
  conversationEmptyState.hidden = true;
  profilePage.hidden = true;
  conversationSection.hidden = false;
  hasActiveConversation = true;
  setProfileMenuOpen(false);
  activeConversationId = conversation ? conversation.id : null;
  activeGroupId = null;
  groupMenu.hidden = true;
  setUnreadIndicator(activeConversationId, false);
  groupChatLink.classList.toggle("chat-preview--active", !conversation);
  if (conversation) {
    groupChatLink.removeAttribute("aria-current");
    conversationTitle.textContent = conversation.otherUser.name;
    conversationSubtitle.textContent = "Private one-to-one conversation";
    conversationAvatar.className = "avatar avatar--lilac avatar--header";
    conversationAvatar.setAttribute("role", "img");
    conversationAvatar.removeAttribute("tabindex");
    conversationAvatar.setAttribute("aria-label", `${conversation.otherUser.name}'s avatar`);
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
    conversationAvatar.setAttribute("role", "img");
    conversationAvatar.removeAttribute("tabindex");
    conversationAvatar.setAttribute("aria-label", "Group avatar");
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
    joinPersonalRoom(conversation.id);
    conversationIntroTitle.textContent =
      `Your conversation with ${conversation.otherUser.name}`;
    conversationIntroDescription.textContent =
      "Messages here are only visible to the two of you.";
    memberStack.hidden = true;
  }

  renderConversations();
  renderGroups();
  messages = [];
  displayMessages();
  loadMessages();
};

const openGroup = (group) => {
  if (membersDialog.open) membersDialog.close();
  if (activeGroupId !== null && activeGroupId !== group.id) chatSocket?.emit("group:leave", { groupId: activeGroupId });
  activeConversationId = null;
  activeGroupId = group.id;
  groupMenu.hidden = false;
  deleteGroupButton.hidden = Number(group.createdBy) !== Number(currentUserId);
  groupMenuPanel.hidden = true;
  groupMenuTrigger.setAttribute("aria-expanded", "false");
  unreadGroupIds.delete(group.id);
  hasActiveConversation = true;
  conversationEmptyState.hidden = true;
  profilePage.hidden = true;
  conversationSection.hidden = false;
  chatApp.classList.remove("chat-app--no-selection", "chat-app--mobile-chats", "chat-app--profile-open");
  conversationTitle.textContent = group.name;
  conversationSubtitle.textContent = "Group conversation";
  conversationAvatar.className = "avatar avatar--group avatar--peach avatar--header";
  conversationAvatar.innerHTML = '<i class="ri-group-line" aria-hidden="true"></i>';
  conversationAvatar.setAttribute("role", "button");
  conversationAvatar.tabIndex = 0;
  conversationAvatar.setAttribute("aria-label", `View members of ${group.name}`);
  conversationIntro.hidden = true;
  memberStack.hidden = true;
  conversationSection.setAttribute("aria-label", `${group.name} group conversation`);
  groupChatLink.classList.remove("chat-preview--active");
  chatSocket?.emit("group:join", { groupId: group.id });
  renderGroups();
  messages = [];
  displayMessages();
  loadMessages();
};

const loadGroupMembers = async () => {
  const group = groups.find((item) => item.id === activeGroupId);
  if (!group) return;
  membersDialog.showModal();
  membersDialogTitle.textContent = `${group.name} members`;
  membersDialogSubtitle.textContent = "Loading members…";
  membersDialogStatus.textContent = "";
  membersList.textContent = "";
  try {
    const response = await axios.get(`/api/groups/${group.id}/members`, requestConfig);
    if (activeGroupId !== group.id || !membersDialog.open) return;
    const { members, createdBy } = response.data.data;
    membersDialogSubtitle.textContent = `${members.length} ${members.length === 1 ? "member" : "members"}`;
    membersList.textContent = "";
    for (const member of members) {
      const row = document.createElement("div");
      row.className = "member-row";
      const avatar = document.createElement("span");
      avatar.className = "user-result__avatar";
      avatar.textContent = makeInitials(member.name);
      const details = document.createElement("span");
      details.className = "member-row__details";
      const name = document.createElement("strong");
      name.textContent = member.name;
      if (Number(member.id) === Number(createdBy)) {
        const badge = document.createElement("span");
        badge.className = "member-row__creator-badge";
        badge.textContent = "Group creator";
        details.append(name, badge);
      } else {
        details.appendChild(name);
      }
      const email = document.createElement("span");
      email.textContent = member.email;
      details.appendChild(email);
      row.append(avatar, details);
      if (Number(createdBy) === Number(currentUserId) && Number(member.id) !== Number(createdBy)) {
        const actions = document.createElement("div");
        actions.className = "member-row__actions";
        const menuButton = document.createElement("button");
        menuButton.className = "icon-button member-row__menu-button";
        menuButton.type = "button";
        menuButton.setAttribute("aria-label", `Actions for ${member.name}`);
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.innerHTML = '<i class="ri-more-2-fill" aria-hidden="true"></i>';
        const menu = document.createElement("div");
        menu.className = "member-row__menu";
        menu.hidden = true;
        const removeButton = document.createElement("button");
        removeButton.className = "member-row__remove";
        removeButton.type = "button";
        removeButton.textContent = "Remove from group";
        menuButton.addEventListener("click", () => {
          const open = menu.hidden;
          for (const otherMenu of membersList.querySelectorAll(".member-row__menu")) {
            otherMenu.hidden = true;
            otherMenu.previousElementSibling.setAttribute("aria-expanded", "false");
          }
          menu.hidden = !open;
          menuButton.setAttribute("aria-expanded", String(open));
        });
        removeButton.addEventListener("click", async () => {
          if (!window.confirm(`Remove ${member.name} from “${group.name}”?`)) return;
          removeButton.disabled = true;
          try {
            await axios.delete(`/api/groups/${group.id}/members/${member.id}`, requestConfig);
            row.remove();
            const remaining = membersList.querySelectorAll(".member-row").length;
            membersDialogSubtitle.textContent = `${remaining} ${remaining === 1 ? "member" : "members"}`;
            membersDialogStatus.textContent = `${member.name} was removed from the group.`;
          } catch (error) {
            membersDialogStatus.textContent = error.response?.data?.message || "Unable to remove this member.";
          } finally {
            removeButton.disabled = false;
          }
        });
        menu.appendChild(removeButton);
        actions.append(menuButton, menu);
        row.appendChild(actions);
      }
      membersList.appendChild(row);
    }
  } catch (error) {
    membersDialogSubtitle.textContent = "";
    membersDialogStatus.textContent = error.response?.data?.message || "Unable to load group members.";
  }
};

const renderUserResults = () => {
  const searchTerm = userSearch.value.trim().toLocaleLowerCase();
  const matches = availableUsers.filter((user) =>
    `${user.name} ${user.email}`.toLocaleLowerCase().includes(searchTerm),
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
    if (groupSelectionMode) {
      const label = document.createElement("label");
      label.className = "user-result user-result--selectable";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedGroupMemberIds.has(user.id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selectedGroupMemberIds.add(user.id);
        else selectedGroupMemberIds.delete(user.id);
      });
      const copy = document.createElement("span");
      copy.className = "user-result__copy";
      const name = document.createElement("strong");
      name.textContent = user.name;
      const email = document.createElement("span");
      email.textContent = user.email;
      copy.append(name, email);
      label.append(checkbox, copy);
      userResults.appendChild(label);
      continue;
    }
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
    action.textContent = `${user.email} · Start a private conversation`;
    copy.append(name, action);
    button.append(avatar, copy);
    button.addEventListener("click", () => startConversation(user));
    userResults.appendChild(button);
  }
};

const openNewChatDialog = async () => {
  newChatDialog.showModal();
  newChatTitle.textContent = "Start a conversation";
  newChatDescription.textContent = "Choose someone to message privately.";
  addPeopleMode = false;
  createGroupButton.hidden = false;
  groupCreateForm.hidden = true;
  groupNameLabel.hidden = false;
  groupNameInput.hidden = false;
  groupNameInput.required = true;
  groupSubmitButton.textContent = "Create group";
  groupSelectionMode = false;
  selectedGroupMemberIds.clear();
  createGroupButton.textContent = "+ New group";
  userSearch.hidden = false;
  userResults.hidden = false;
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

const joinPersonalRoom = (conversationId) => {
  if (
    !chatSocket?.connected ||
    conversationId === null ||
    conversationId === undefined
  ) {
    return;
  }

  chatSocket.emit("join_room", { conversationId });
};

const leavePersonalRoom = (conversationId) => {
  if (!chatSocket?.connected || conversationId === null || conversationId === undefined) return;
  chatSocket.emit("leave_room", { conversationId });
};

const joinLoadedPersonalRooms = () => {
  for (const conversation of conversations) {
    joinPersonalRoom(conversation.id);
  }
};

const handleIncomingSocketMessage = (incomingMessage) => {
  const message = {
    ...incomingMessage,
    isMine: incomingMessage.userId === currentUserId,
  };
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

  if (
    hasActiveConversation &&
    activeGroupId === null &&
    message.conversationId === activeConversationId
  ) {
    mergeMessages([message]);
    if (!message.isMine) {
      markConversationRead(activeConversationId);
    }
  } else if (!message.isMine) {
    setUnreadIndicator(message.conversationId, true);
  }
};

const handleIncomingGroupMessage = (incomingMessage) => {
  const message = { ...incomingMessage, isMine: incomingMessage.userId === currentUserId };
  const groupId = Number(message.groupId);
  const group = groups.find(
    (item) => Number(item.id) === groupId,
  );
  if (group) {
    group.lastMessage = message;
    group.updatedAt = message.createdAt;
  }

  if (Number(activeGroupId) === groupId) {
    unreadGroupIds.delete(groupId);
    mergeMessages([message]);
  } else if (!message.isMine) {
    unreadGroupIds.add(groupId);
    showAppNotice(
      `New message in ${group?.name || "a group"} from ${
        message.senderName || "a group member"
      }`,
    );
  }
  renderGroups();
};

const removeDeletedMediaMessage = (deletedMessage) => {
  const messageId = Number(deletedMessage.id);
  const groupId = deletedMessage.groupId;
  const conversationId = deletedMessage.conversationId ?? null;
  const isActiveTarget =
    hasActiveConversation &&
    (groupId !== undefined
      ? Number(activeGroupId) === Number(groupId)
      : activeGroupId === null && activeConversationId === conversationId);

  if (isActiveTarget) {
    messages = messages.filter((message) => Number(message.id) !== messageId);
    displayMessages();
  }

  if (groupId !== undefined) {
    const group = groups.find((item) => Number(item.id) === Number(groupId));
    if (Number(group?.lastMessage?.id) === messageId) {
      group.lastMessage = null;
      group.updatedAt = group.createdAt;
      renderGroups();
    }
    return;
  }

  if (conversationId === null) {
    if (latestGroupMessageId === messageId) {
      latestGroupMessageId = null;
      groupChatLink.querySelector(".chat-preview__message").textContent =
        "Group conversation";
      groupChatLink.querySelector("time").textContent = "";
    }
    return;
  }

  const conversation = conversations.find(
    (item) => Number(item.id) === Number(conversationId),
  );
  if (Number(conversation?.lastMessage?.id) === messageId) {
    conversation.lastMessage = null;
    renderConversations();
  }
};

const connectChatSocket = () => {
  if (!token) {
    return;
  }

  if (typeof io !== "function") {
    showError("Socket.IO could not load. Check the server connection.");
    return;
  }

  chatSocket = io({
    auth: { token },
  });

  chatSocket.on("connect", () => showError(""));

  chatSocket.on("chat:authenticated", ({ userId }) => {
    currentUserId = userId;
    const activeGroup = groups.find((group) => group.id === activeGroupId);
    deleteGroupButton.hidden = !activeGroup || Number(activeGroup.createdBy) !== Number(currentUserId);
    if (hasAuthenticatedChatSocket) {
      loadMessages();
      loadConversations();
    }
    loadUnreadConversations();
    joinLoadedPersonalRooms();
    groups.forEach((group) => chatSocket.emit("group:join", { groupId: group.id }));
    hasAuthenticatedChatSocket = true;
  });

  chatSocket.on("chat:message", handleIncomingSocketMessage);
  chatSocket.on("new_message", handleIncomingSocketMessage);
  chatSocket.on("group:message", handleIncomingGroupMessage);
  chatSocket.on("chat:message:deleted", removeDeletedMediaMessage);
  chatSocket.on("group:message:deleted", removeDeletedMediaMessage);
  chatSocket.on("group:added", (group) => {
    upsertGroup(group);
    chatSocket.emit("group:join", { groupId: group.id }, (result) => {
      if (!result?.success) {
        loadGroups();
        return;
      }
      if (activeGroupId === group.id) loadMessages();
    });
  });
  chatSocket.on("group:removed", ({ groupId }) => {
    groups = groups.filter((group) => group.id !== groupId);
    renderGroups();
    if (activeGroupId === groupId) {
      if (membersDialog.open) membersDialog.close();
      openConversation(null);
    }
  });
  chatSocket.on("group:updated", (group) => {
    upsertGroup(group);
    if (activeGroupId === group.id) {
      deleteGroupButton.hidden = Number(group.createdBy) !== Number(currentUserId);
    }
  });

  chatSocket.on("connect_error", (error) => {
    console.error("Socket.IO connection failed:", error);
    if (
      error.data?.code === "AUTH_INVALID" ||
      error.data?.code === "AUTH_REQUIRED"
    ) {
      localStorage.removeItem("token");
      window.location.replace("/");
    } else {
      console.error("Socket.IO connection error details:", error.message);
      showError("Real-time connection unavailable. Reconnecting...");
    }
  });
};

mobileProfileTrigger.addEventListener("click", openProfilePage);
mobileChatsTrigger.addEventListener("click", () => {
  chatApp.classList.add("chat-app--mobile-chats");
});
profileMenuTrigger.addEventListener("click", () => {
  setProfileMenuOpen(profileMenu.hidden);
});
profileMenu.addEventListener("click", (event) => {
  const actionButton = event.target.closest("[data-profile-action]");
  if (!actionButton) {
    return;
  }

  const action = actionButton.dataset.profileAction;
  setProfileMenuOpen(false);
  if (action === "profile") {
    openProfilePage();
  } else if (action === "settings") {
    showAppNotice("Settings are coming soon.");
  } else if (action === "logout") {
    localStorage.removeItem("token");
    window.location.replace("/");
  }
});
document.addEventListener("click", (event) => {
  if (
    !profileMenu.contains(event.target) &&
    !profileMenuTrigger.contains(event.target)
  ) {
    setProfileMenuOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setProfileMenuOpen(false);
  }
});
backToChatButton.addEventListener("click", closeProfilePage);

profileNameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = profileNameInput.value.trim();
  if (!name) {
    setProfileStatus(nameStatus, "Enter a name before saving.", true);
    profileNameInput.focus();
    return;
  }

  const submitButton = profileNameForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setProfileStatus(nameStatus, "");
  try {
    const response = await axios.patch(
      "/api/profile/name",
      { name },
      requestConfig,
    );
    updateProfileDisplay(response.data.data);
    setProfileStatus(nameStatus, "Your name has been updated.");
  } catch (error) {
    showProfileError(error, nameStatus, "Unable to update your name.");
  } finally {
    submitButton.disabled = false;
  }
});

newEmailInput.addEventListener("input", () => {
  if (pendingEmail) {
    const matchesPendingEmail =
      newEmailInput.value.trim().toLowerCase() === pendingEmail;
    emailVerifyForm.hidden = !matchesPendingEmail;
    setProfileStatus(
      emailStatus,
      matchesPendingEmail
        ? `A verification code was sent to ${pendingEmail}.`
        : `A verification code is pending for ${pendingEmail}.`,
    );
  }
});

emailRequestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const newEmail = newEmailInput.value.trim().toLowerCase();
  const submitButton = emailRequestForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setProfileStatus(emailStatus, "");

  try {
    const response = await axios.post(
      "/api/profile/email/request",
      { newEmail },
      requestConfig,
    );
    pendingEmail = newEmail;
    emailOtpInput.value = "";
    emailVerifyForm.hidden = false;
    setProfileStatus(emailStatus, response.data.message);
    emailOtpInput.focus();
  } catch (error) {
    showProfileError(
      error,
      emailStatus,
      "Unable to send a verification code.",
    );
  } finally {
    submitButton.disabled = false;
  }
});

emailVerifyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!pendingEmail) {
    setProfileStatus(
      emailStatus,
      "Request a verification code for your new email first.",
      true,
    );
    return;
  }

  const submitButton = emailVerifyForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setProfileStatus(emailStatus, "");
  try {
    const response = await axios.post(
      "/api/profile/email/verify",
      { newEmail: pendingEmail, otp: emailOtpInput.value.trim() },
      requestConfig,
    );
    updateProfileDisplay(response.data.data);
    pendingEmail = "";
    emailRequestForm.reset();
    emailOtpInput.value = "";
    emailVerifyForm.hidden = true;
    setProfileStatus(emailStatus, "Your email address has been updated.");
  } catch (error) {
    showProfileError(
      error,
      emailStatus,
      "Unable to verify your email address.",
    );
  } finally {
    submitButton.disabled = false;
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(passwordForm);
  const submitButton = passwordForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setProfileStatus(passwordStatus, "");
  try {
    const response = await axios.patch(
      "/api/profile/password",
      Object.fromEntries(formData.entries()),
      requestConfig,
    );
    passwordForm.reset();
    setProfileStatus(
      passwordStatus,
      response.data.message || "Your password has been updated.",
    );
  } catch (error) {
    showProfileError(error, passwordStatus, "Unable to update your password.");
  } finally {
    submitButton.disabled = false;
  }
});

messageInput.addEventListener("input", () => {
  resizeInput();
});
mediaButton.addEventListener("click", () => {
  attachmentMenu.hidden = !attachmentMenu.hidden;
  mediaButton.setAttribute("aria-expanded", String(!attachmentMenu.hidden));
});
attachmentMenu.addEventListener("click", (event) => {
  const choice = event.target.closest("[data-media-kind]");
  if (!choice) return;

  const acceptByKind = {
    image: "image/*",
    video: "video/*",
    file: "*/*",
  };
  mediaInput.accept = acceptByKind[choice.dataset.mediaKind];
  attachmentMenu.hidden = true;
  mediaButton.setAttribute("aria-expanded", "false");
  mediaInput.click();
});
const closeMediaActionMenus = () => {
  for (const actions of document.querySelectorAll(".media-actions")) {
    const menu = actions.querySelector(".media-actions__menu");
    if (menu.hidden) continue;
    menu.hidden = true;
  }
};
const positionMediaActionMenu = (menu, x, y) => {
  const areaRect = messageArea.getBoundingClientRect();
  const padding = 8;
  const gap = 5;

  menu.hidden = false;
  menu.style.maxHeight = `${Math.max(0, areaRect.height - padding * 2 - 12)}px`;
  menu.style.maxWidth = `${Math.max(0, areaRect.width - padding * 2)}px`;
  const menuRect = menu.getBoundingClientRect();
  const spaceBelow = areaRect.bottom - y - gap - padding;
  const spaceAbove = y - areaRect.top - gap - padding;

  let top;
  if (menuRect.height <= spaceBelow) {
    top = y + gap;
  } else if (menuRect.height <= spaceAbove) {
    top = y - menuRect.height - gap;
  } else if (spaceBelow >= spaceAbove) {
    top = y + gap;
  } else {
    top = y - menuRect.height - gap;
  }

  const minTop = areaRect.top + padding;
  const maxTop = Math.max(
    minTop,
    areaRect.bottom - padding - menuRect.height,
  );
  const maxLeft = Math.max(
    areaRect.left + padding,
    areaRect.right - padding - menuRect.width,
  );
  menu.style.top = `${Math.min(Math.max(top, minTop), maxTop)}px`;
  menu.style.left = `${Math.min(
    Math.max(x, areaRect.left + padding),
    maxLeft,
  )}px`;
};
document.addEventListener("click", (event) => {
  if (
    !attachmentMenu.hidden &&
    !attachmentMenu.contains(event.target) &&
    !mediaButton.contains(event.target)
  ) {
    attachmentMenu.hidden = true;
    mediaButton.setAttribute("aria-expanded", "false");
  }
  if (!event.target.closest(".media-actions")) closeMediaActionMenus();
});
messageArea.addEventListener("scroll", closeMediaActionMenus, { passive: true });
mediaInput.addEventListener("change", async () => {
  const [file] = mediaInput.files || [];
  mediaInput.value = "";
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) {
    showError("Files must be 25 MB or smaller");
    return;
  }
  if (messageInput.value.trim().length > 1200) {
    showError("Media captions must be 1200 characters or fewer");
    return;
  }
  if (!hasActiveConversation) {
    showError("Open a chat before sending an attachment");
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  if (activeGroupId !== null) {
    formData.append("groupId", String(activeGroupId));
  } else if (activeConversationId !== null) {
    formData.append("conversationId", String(activeConversationId));
  }
  formData.append("caption", messageInput.value.trim());

  mediaButton.disabled = true;
  sendButton.disabled = true;
  mediaUploadProgress.hidden = false;
  mediaUploadStatus.textContent = `Uploading ${file.name}…`;
  mediaUploadBar.value = 0;
  showError("");
  try {
    const response = await axios.post("/api/media", formData, {
      ...requestConfig,
      onUploadProgress: ({ loaded, total }) => {
        if (!total) return;
        const progress = Math.round((loaded / total) * 100);
        mediaUploadBar.value = progress;
        mediaUploadStatus.textContent =
          progress >= 100
            ? "Upload complete. Sending to chat…"
            : `Uploading ${file.name} (${progress}%)`;
      },
    });
    const message = response.data.data;
    if (message.groupId !== undefined) {
      handleIncomingGroupMessage(message);
    } else {
      handleIncomingSocketMessage(message);
    }
    messageInput.value = "";
    resizeInput();
    messageInput.focus();
    mediaUploadProgress.hidden = true;
  } catch (error) {
    mediaUploadProgress.hidden = true;
    handleError(error);
  } finally {
    mediaButton.disabled = false;
    sendButton.disabled = false;
  }
});

emojiButton.addEventListener("click", () => {
  const isOpening = emojiPicker.hidden;
  emojiPicker.hidden = !isOpening;
  emojiButton.setAttribute("aria-expanded", String(isOpening));
  if (isOpening) emojiPickerElement.focus();
});

emojiPickerElement.addEventListener("emoji-click", (event) => {
  const emoji = event.detail.unicode;
  const start = messageInput.selectionStart;
  const end = messageInput.selectionEnd;
  const value = messageInput.value;
  if (value.length + emoji.length > Number(messageInput.maxLength)) return;
  messageInput.value = value.slice(0, start) + emoji + value.slice(end);
  const caret = start + emoji.length;
  messageInput.setSelectionRange(caret, caret);
  resizeInput();
  messageInput.focus();
});

document.addEventListener("click", (event) => {
  if (!groupMenu.hidden && !groupMenu.contains(event.target)) {
    groupMenuPanel.hidden = true;
    groupMenuTrigger.setAttribute("aria-expanded", "false");
  }
  if (!emojiPicker.hidden && !emojiPicker.contains(event.target) && !emojiButton.contains(event.target)) {
    emojiPicker.hidden = true;
    emojiButton.setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !emojiPicker.hidden) {
    emojiPicker.hidden = true;
    emojiButton.setAttribute("aria-expanded", "false");
    emojiButton.focus();
  }
});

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

conversationAvatar.addEventListener("click", () => {
  if (activeGroupId !== null) loadGroupMembers();
});
conversationAvatar.addEventListener("keydown", (event) => {
  if (activeGroupId !== null && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    loadGroupMembers();
  }
});
closeMembersDialog.addEventListener("click", () => membersDialog.close());

newChatButton.addEventListener("click", openNewChatDialog);
groupMenuTrigger.addEventListener("click", () => {
  const opening = groupMenuPanel.hidden;
  groupMenuPanel.hidden = !opening;
  groupMenuTrigger.setAttribute("aria-expanded", String(opening));
});
addGroupPeopleButton.addEventListener("click", async () => {
  const activeGroup = groups.find((group) => group.id === activeGroupId);
  if (!activeGroup) return;
  groupMenuPanel.hidden = true;
  groupMenuTrigger.setAttribute("aria-expanded", "false");
  addPeopleMode = true;
  newChatDialog.showModal();
  newChatTitle.textContent = "Add people";
  newChatDescription.textContent = `Choose people to add to ${activeGroup.name}.`;
  groupCreateForm.hidden = false;
  groupSelectionMode = true;
  selectedGroupMemberIds.clear();
  groupNameLabel.hidden = true;
  groupNameInput.hidden = true;
  groupNameInput.required = false;
  groupSubmitButton.textContent = "Add people";
  createGroupButton.hidden = true;
  userSearch.hidden = false;
  userResults.hidden = false;
  userSearch.value = "";
  userSearchStatus.textContent = "Choose people to add to this group.";
  userResults.textContent = "";
  try {
    const response = await axios.get("/api/users", requestConfig);
    availableUsers = response.data.data;
    renderUserResults();
    userSearch.focus();
  } catch (error) {
    handleError(error, userSearchStatus);
  }
});
createGroupButton.addEventListener("click", () => {
  groupCreateForm.hidden = !groupCreateForm.hidden;
  groupSelectionMode = !groupCreateForm.hidden;
  selectedGroupMemberIds.clear();
  createGroupButton.textContent = groupSelectionMode ? "Back to private chat" : "+ New group";
  newChatTitle.textContent = groupSelectionMode ? "Create a group" : "Start a conversation";
  newChatDescription.textContent = groupSelectionMode
    ? "Name your group and choose who to add."
    : "Choose someone to message privately.";
  userResults.hidden = false;
  userSearch.hidden = false;
  userSearchStatus.textContent = groupSelectionMode ? "Select members for your group." : "";
  renderUserResults();
  if (!groupCreateForm.hidden) groupNameInput.focus();
});
deleteGroupButton.addEventListener("click", async () => {
  const group = groups.find((item) => item.id === activeGroupId);
  if (!group || Number(group.createdBy) !== Number(currentUserId)) return;
  if (!window.confirm(`Delete “${group.name}” and all of its messages? This cannot be undone.`)) return;
  deleteGroupButton.disabled = true;
  try {
    await axios.delete(`/api/groups/${group.id}`, requestConfig);
    groups = groups.filter((item) => item.id !== group.id);
    renderGroups();
    openConversation(null);
  } catch (error) {
    handleError(error);
  } finally {
    deleteGroupButton.disabled = false;
  }
});
leaveGroupButton.addEventListener("click", async () => {
  const group = groups.find((item) => item.id === activeGroupId);
  if (!group) return;
  const isCreator = Number(group.createdBy) === Number(currentUserId);
  const confirmation = isCreator
    ? `Leave “${group.name}”? Group ownership will pass to another member.`
    : `Leave “${group.name}”? You will need to be added again to rejoin.`;
  if (!window.confirm(confirmation)) return;
  leaveGroupButton.disabled = true;
  try {
    await axios.post(`/api/groups/${group.id}/leave`, {}, requestConfig);
    groups = groups.filter((item) => item.id !== group.id);
    renderGroups();
    openConversation(null);
  } catch (error) {
    handleError(error);
  } finally {
    leaveGroupButton.disabled = false;
  }
});
groupCreateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const memberIds = [...selectedGroupMemberIds];
  if (memberIds.length === 0) {
    userSearchStatus.textContent = "Select at least one person to add.";
    return;
  }
  try {
    if (addPeopleMode) {
      const response = await axios.post(
        `/api/groups/${activeGroupId}/members`,
        { memberIds },
        requestConfig,
      );
      upsertGroup(response.data.data.group);
      const addedCount = response.data.data.addedMemberIds.length;
      newChatDialog.close();
      groupCreateForm.reset();
      addPeopleMode = false;
      groupSelectionMode = false;
      selectedGroupMemberIds.clear();
      createGroupButton.hidden = false;
      showAppNotice(addedCount ? `Added ${addedCount} ${addedCount === 1 ? "person" : "people"} to the group` : "Those people are already in the group");
      return;
    }
    const response = await axios.post("/api/groups", { name: groupNameInput.value.trim(), memberIds }, requestConfig);
    upsertGroup(response.data.data);
    newChatDialog.close();
    groupCreateForm.reset();
    groupCreateForm.hidden = true;
    groupSelectionMode = false;
    addPeopleMode = false;
    selectedGroupMemberIds.clear();
    createGroupButton.textContent = "+ New group";
    createGroupButton.hidden = false;
    groupNameLabel.hidden = false;
    groupNameInput.hidden = false;
  groupNameInput.required = true;
    userSearch.hidden = false;
    userResults.hidden = false;
    openGroup(response.data.data);
  } catch (error) {
    handleError(error, userSearchStatus);
  }
});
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
  if (!hasActiveConversation) {
    return;
  }

  const messageText = messageInput.value.trim();

  if (messageText === "") {
    messageInput.focus();
    return;
  }

  sendButton.disabled = true;
  showError("");

  try {
    const groupId = activeGroupId;
    const conversationId = activeConversationId;
    const endpoint =
      groupId !== null
        ? `/api/groups/${groupId}/messages`
        : conversationId === null
        ? "/api/messages"
        : `/api/conversations/${conversationId}/messages`;
    const payload = groupId !== null ? { message: messageText, groupId } : { message: messageText, conversationId };
    let message;

    if (chatSocket?.connected) {
      const socketEvent = groupId !== null ? "group:send" : conversationId === null ? "chat:send" : "new_message";
      message = await new Promise((resolve, reject) => {
        chatSocket.timeout(10000).emit(socketEvent, payload, (error, result) => {
          if (error) {
            reject(new Error("No confirmation received from the chat server."));
            return;
          }
          if (!result?.success) {
            reject(new Error(result?.message || "Unable to send chat message"));
            return;
          }
          resolve(result.data);
        });
      });
    } else {
      const response = await axios.post(
        endpoint,
        { message: messageText },
        requestConfig,
      );
      message = response.data.data;
    }

    updateLatestPreview(message);
    if (groupId === activeGroupId || (groupId === null && conversationId === activeConversationId)) {
      mergeMessages([message]);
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
loadGroups();
loadMessages();
loadUnreadConversations();
loadProfile();
connectChatSocket();
