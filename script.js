// ===================== SUPABASE INIT =====================
const SUPABASE_URL = "https://crpndyibexzwmbbliapr.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNycG5keWliZXh6d21iYmxpYXByIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3OTc4NDMsImV4cCI6MjA5MjM3Mzg0M30.a0-o7y80WkPltatZpdI_f7S_q5dqsnLG8PU2xQouTfk";

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ===================== SETTINGS =====================
const OWNER_PASSWORD = "iloveyousophiamoniquemybabyloves";

let isOwner = false;
let failedAttempts = 0;
const MAX_FAILED_ATTEMPTS = 3;

let editingPending = null;
let editingReply = null;
let editingPublished = null;
let editingPublishedReply = null;

// ===================== INIT =====================
window.onload = async () => {
  document.getElementById("ownerLoginBtn").onclick = loginOwner;

  await displayMessages();
  await displayPendingMessages();
  await displayPendingReplies();
};

// ===================== OWNER LOGIN =====================
function loginOwner() {
  const input = document.getElementById("ownerPasswordInput");
  const msg = document.getElementById("ownerLoginMessage");

  const pass = input.value.trim();

  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    msg.textContent = "Blocked (3 attempts reached)";
    return;
  }

  if (!pass) {
    isOwner = false;
    msg.textContent = "Visitor mode";
    toggleOwner(false);
    return;
  }

  if (pass === OWNER_PASSWORD) {
    isOwner = true;
    failedAttempts = 0;
    msg.textContent = "Owner logged in ✔";
    toggleOwner(true);

    displayMessages();
    displayPendingMessages();
    displayPendingReplies();

    input.value = "";
    return;
  }

  failedAttempts++;
  isOwner = false;
  msg.textContent = `Wrong password (${failedAttempts}/${MAX_FAILED_ATTEMPTS})`;
  toggleOwner(false);
}

function toggleOwner(state) {
  document.querySelectorAll(".ownerOnly").forEach(e => {
    e.style.display = state ? "block" : "none";
  });
}

// ===================== UTIL DATE FORMAT =====================
function formatDateTime(dateString) {
  const d = new Date(dateString);
  const pad = (num) => num.toString().padStart(2, "0");
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hour = pad(d.getHours());
  const min = pad(d.getMinutes());
  const sec = pad(d.getSeconds());
  return `${day}/${month}/${year} ; ${hour}:${min}:${sec}`;
}

// ===================== SEND MESSAGE =====================
async function sendLetter() {
  const msg = document.getElementById("message").value.trim();
  const file = document.getElementById("imageInput").files[0];

  if (!msg) return alert("Write something!");

  const image = file ? await toBase64(file) : null;

  const { error } = await client.from("pendingMessages").insert([{
    text: msg,
    image,
    timestamp: new Date().toISOString()
  }]);

  if (error) return alert(error.message);

  document.getElementById("message").value = "";
  document.getElementById("imageInput").value = "";

  displayPendingMessages();
}

// ===================== DISPLAY MESSAGES =====================
async function displayMessages() {
  const { data } = await client
    .from("anonymousMessages")
    .select("*")
    .order("entryNumber", { ascending: false }); // latest on top

  const box = document.getElementById("messageList");
  box.innerHTML = "";

  if (!data || data.length === 0) {
    box.innerHTML = "<p>There are still no messages, be the first baby!</p>";
    return;
  }

  data.forEach((m) => {
    const div = document.createElement("div");

    div.innerHTML = `
      <div><b>baby #${m.entryNumber}</b></div>
      <p>${m.text}</p>

      ${
        isOwner
          ? `
        <button onclick="openEditPublished('${m.id}')">Edit</button>
        <button onclick="deleteMessage('${m.id}')">Delete</button>
      `
          : ""
      }

      <div style="font-size:12px;margin-left:10px">
        ${(m.replies || [])
          .map(
            (r, i) => `
          <div>
            <small><b>reply baby #${i + 1}</b></small><br/>
            <small>${r.text}</small><br/>
            <small>${r.timestamp || ""}</small>

            ${
              isOwner
                ? `
              <button onclick="editPublishedReply('${m.id}', ${i})">Edit</button>
              <button onclick="deletePublishedReply('${m.id}', ${i})">Delete</button>
            `
                : ""
            }
          </div>
        `
          )
          .join("")}
      </div>

      <form onsubmit="submitReply(event, ${m.entryNumber})">
        <input name="reply" placeholder="Reply..." required />
        <button>Send</button>
      </form>
    `;

    box.appendChild(div);
  });
}

// ===================== APPROVE MESSAGE =====================
async function approveMessage(id) {
  const { data } = await client.from("pendingMessages").select("*").eq("id", id).single();

  const { data: all } = await client.from("anonymousMessages").select("entryNumber");

  const entryNumber = (all?.length || 0) + 1;

  // Format timestamp when showing approved message timestamp
  const formattedTimestamp = formatDateTime(data.timestamp);

  await client.from("anonymousMessages").insert([{
    text: data.text,
    image: data.image,
    // store the timestamp as ISO but display formatted in UI
    timestamp: data.timestamp,
    entryNumber,
    replies: []
  }]);

  await client.from("pendingMessages").delete().eq("id", id);

  displayPendingMessages();
  displayMessages();

  alert(`Message approved. Sent at: ${formattedTimestamp}`);
}

// ===================== PENDING MESSAGES =====================
async function displayPendingMessages() {
  if (!isOwner) return;

  const { data } = await client.from("pendingMessages").select("*");

  const box = document.getElementById("pendingList");
  box.innerHTML = "";

  (data || []).forEach((m) => {
    const formattedTimestamp = formatDateTime(m.timestamp);

    const div = document.createElement("div");

    div.innerHTML = `
      <p>${m.text}</p>
      <small>Sent: ${formattedTimestamp}</small>

      <button onclick="approveMessage('${m.id}')">Approve</button>
      <button onclick="deletePending('${m.id}')">Delete</button>
      <button onclick="openEditPending('${m.id}')">Edit</button>
    `;

    box.appendChild(div);
  });
}

// ===================== PENDING REPLIES =====================
async function displayPendingReplies() {
  if (!isOwner) return;

  const { data } = await client.from("pendingReplies").select("*");

  const box = document.getElementById("pendingRepliesList");
  box.innerHTML = "";

  (data || []).forEach((r) => {
    const formattedTimestamp = formatDateTime(r.timestamp);

    const div = document.createElement("div");

    div.innerHTML = `
      <p>reply baby #${r.entryNumber}</p>
      <small>${r.text}</small><br/>
      <small>${formattedTimestamp}</small>

      <button onclick="approveReply('${r.id}')">Approve</button>
      <button onclick="deleteReply('${r.id}')">Delete</button>
      <button onclick="openEditReply('${r.id}')">Edit</button>
    `;

    box.appendChild(div);
  });
}

// ===================== REPLY =====================
async function submitReply(e, entryNumber) {
  e.preventDefault();

  const text = e.target.reply.value;

  await client.from("pendingReplies").insert([{
    entryNumber,
    text,
    timestamp: new Date().toISOString()
  }]);

  e.target.reset();
}

// ===================== APPROVE REPLY =====================
async function approveReply(id) {
  const { data: replyData } = await client.from("pendingReplies").select("*").eq("id", id).single();

  // Get the current message
  const { data: messageData } = await client.from("anonymousMessages").select("*").eq("entryNumber", replyData.entryNumber).single();

  if (!messageData) {
    alert("Original message not found.");
    return;
  }

  // Format timestamp for alert display
  const formattedTimestamp = formatDateTime(replyData.timestamp);

  // Add reply to message replies array
  const updatedReplies = messageData.replies || [];
  updatedReplies.push({
    text: replyData.text,
    timestamp: replyData.timestamp
  });

  // Update the message in DB
  await client.from("anonymousMessages").update({ replies: updatedReplies }).eq("id", messageData.id);

  // Delete from pendingReplies
  await client.from("pendingReplies").delete().eq("id", id);

  displayPendingReplies();
  displayMessages();

  alert(`Reply approved. Sent at: ${formattedTimestamp}`);
}

// ===================== DELETE =====================
async function deleteMessage(id) {
  await client.from("anonymousMessages").delete().eq("id", id);
  displayMessages();
}

async function deletePending(id) {
  await client.from("pendingMessages").delete().eq("id", id);
  displayPendingMessages();
}

async function deleteReply(id) {
  await client.from("pendingReplies").delete().eq("id", id);
  displayPendingReplies();
}

async function deletePublishedReply(messageId, replyIndex) {
  const { data } = await client.from("anonymousMessages").select("*").eq("id", messageId).single();

  if (!data) return;

  const newReplies = (data.replies || []).filter((_, i) => i !== replyIndex);

  await client.from("anonymousMessages").update({ replies: newReplies }).eq("id", messageId);

  displayMessages();
}

// ===================== UTIL =====================
function toBase64(file) {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.readAsDataURL(file);
  });
}

// ===================== EDITING PENDING MESSAGE =====================
async function openEditPending(id) {
  const { data } = await client.from("pendingMessages").select("*").eq("id", id).single();
  if (!data) return alert("Message not found.");

  editingPending = id;
  openEditModal(data.text);
}

async function publishPendingMessage() {
  if (!editingPending) return;

  const newText = document.getElementById("editTextarea").value.trim();
  if (!newText) return alert("Message cannot be empty.");

  await client.from("pendingMessages").update({ text: newText }).eq("id", editingPending);

  editingPending = null;
  closeEditModal();

  displayPendingMessages();
}

// ===================== EDITING PENDING REPLY =====================
async function openEditReply(id) {
  const { data } = await client.from("pendingReplies").select("*").eq("id", id).single();
  if (!data) return alert("Reply not found.");

  editingReply = id;
  openEditModal(data.text);
}

async function publishPendingReply() {
  if (!editingReply) return;

  const newText = document.getElementById("editTextarea").value.trim();
  if (!newText) return alert("Reply cannot be empty.");

  await client.from("pendingReplies").update({ text: newText }).eq("id", editingReply);

  editingReply = null;
  closeEditModal();

  displayPendingReplies();
}

// ===================== EDITING PUBLISHED MESSAGE =====================
async function openEditPublished(id) {
  const { data } = await client.from("anonymousMessages").select("*").eq("id", id).single();
  if (!data) return alert("Message not found.");

  editingPublished = id;
  openEditModal(data.text);
}

async function publishPublishedMessage() {
  if (!editingPublished) return;

  const newText = document.getElementById("editTextarea").value.trim();
  if (!newText) return alert("Message cannot be empty.");

  await client.from("anonymousMessages").update({ text: newText }).eq("id", editingPublished);

  editingPublished = null;
  closeEditModal();

  displayMessages();
}

// ===================== EDITING PUBLISHED REPLY =====================
async function editPublishedReply(messageId, replyIndex) {
  const { data } = await client.from("anonymousMessages").select("*").eq("id", messageId).single();
  if (!data) return alert("Message not found.");
  if (!data.replies || !data.replies[replyIndex]) return alert("Reply not found.");

  editingPublishedReply = { messageId, replyIndex };
  openEditModal(data.replies[replyIndex].text);
}

async function publishPublishedReply() {
  if (!editingPublishedReply) return;

  const newText = document.getElementById("editTextarea").value.trim();
  if (!newText) return alert("Reply cannot be empty.");

  const { messageId, replyIndex } = editingPublishedReply;

  const { data } = await client.from("anonymousMessages").select("*").eq("id", messageId).single();
  if (!data) {
    alert("Message not found.");
    return;
  }

  let newReplies = data.replies || [];
  if (!newReplies[replyIndex]) {
    alert("Reply not found.");
    return;
  }

  // Update reply text but preserve timestamp
  newReplies[replyIndex] = { ...newReplies[replyIndex], text: newText };

  await client.from("anonymousMessages").update({ replies: newReplies }).eq("id", messageId);

  editingPublishedReply = null;
  closeEditModal();

  displayMessages();
}

// ===================== MODAL CONTROL =====================
function openEditModal(text) {
  const modal = document.getElementById("editModal");
  const textarea = document.getElementById("editTextarea");
  textarea.value = text || "";
  modal.style.display = "block";

  // Adjust buttons dynamically
  let publishBtn = modal.querySelector("button:nth-child(2)");
  let cancelBtn = modal.querySelector("button:nth-child(3)");

  // Remove previous eventListeners by cloning
  let newPublishBtn = publishBtn.cloneNode(true);
  publishBtn.parentNode.replaceChild(newPublishBtn, publishBtn);

  let newCancelBtn = cancelBtn.cloneNode(true);
  cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

  newCancelBtn.onclick = closeEditModal;

  newPublishBtn.onclick = () => {
    if (editingPending) {
      publishPendingMessage();
    } else if (editingReply) {
      publishPendingReply();
    } else if (editingPublished) {
      publishPublishedMessage();
    } else if (editingPublishedReply) {
      publishPublishedReply();
    }
  };
}

function closeEditModal() {
  const modal = document.getElementById("editModal");
  modal.style.display = "none";
  editingPending = null;
  editingReply = null;
  editingPublished = null;
  editingPublishedReply = null;
}

// ===================== SEND MESSAGE =====================
async function sendLetter() {
  const msg = document.getElementById("message").value.trim();
  const file = document.getElementById("imageInput").files[0];
  const output = document.getElementById("output");

  if (!msg) return alert("Write something!");

  const image = file ? await toBase64(file) : null;

  const { error } = await client.from("pendingMessages").insert([{
    text: msg,
    image,
    timestamp: new Date().toISOString()
  }]);

  if (error) return alert(error.message);

  document.getElementById("message").value = "";
  document.getElementById("imageInput").value = "";

  displayPendingMessages();

  output.textContent = "message sent for approval, thank you baby!";
  setTimeout(() => {
    output.textContent = "";
  }, 4000);
}

// ===================== REPLY =====================
async function submitReply(e, entryNumber) {
  e.preventDefault();

  const text = e.target.reply.value;
  const output = document.getElementById("output");

  await client.from("pendingReplies").insert([{
    entryNumber,
    text,
    timestamp: new Date().toISOString()
  }]);

  e.target.reset();

  output.textContent = "reply sent for approval, thank you baby!";
  setTimeout(() => {
    output.textContent = "";
  }, 4000);
}

// ===================== DISPLAY MESSAGES =====================
async function displayMessages() {
  const { data } = await client
    .from("anonymousMessages")
    .select("*")
    .order("entryNumber", { ascending: false }); // latest on top

  const box = document.getElementById("messageList");
  box.innerHTML = "";

  if (!data || data.length === 0) {
    box.innerHTML = "<p>There are still no messages, be the first baby!</p>";
    return;
  }

  data.forEach((m) => {
    const div = document.createElement("div");
    const formattedTimestamp = formatDateTime(m.timestamp);

    div.innerHTML = `
      <div><b>baby #${m.entryNumber}</b> <small style="font-size:12px;color:#555;">Sent for approval: ${formattedTimestamp}</small></div>
      <p>${m.text}</p>

      ${
        isOwner
          ? `
        <button onclick="openEditPublished('${m.id}')">Edit</button>
        <button onclick="deleteMessage('${m.id}')">Delete</button>
      `
          : ""
      }

      <div style="font-size:12px;margin-left:10px">
        ${(m.replies || [])
          .map(
            (r, i) => {
              const replyTimestamp = r.timestamp ? formatDateTime(r.timestamp) : "";
              return `
                <div>
                  <small><b>reply baby #${i + 1}</b></small><br/>
                  <small>${r.text}</small><br/>
                  <small style="color:#555;">Sent for approval: ${replyTimestamp}</small>

                  ${
                    isOwner
                      ? `
                    <button onclick="editPublishedReply('${m.id}', ${i})">Edit</button>
                    <button onclick="deletePublishedReply('${m.id}', ${i})">Delete</button>
                  `
                      : ""
                  }
                </div>
              `;
            }
          )
          .join("")}
      </div>

      <form onsubmit="submitReply(event, ${m.entryNumber})">
        <input name="reply" placeholder="Reply..." required />
        <button>Send</button>
      </form>
    `;

    box.appendChild(div);
  });
}

// ===================== SEND MESSAGE =====================
async function sendLetter() {
  const msg = document.getElementById("message").value.trim();
  const file = document.getElementById("imageInput").files[0];
  const output = document.getElementById("output");

  if (!msg) return alert("Write something!");

  const image = file ? await toBase64(file) : null;

  const { error } = await client.from("pendingMessages").insert([
    {
      text: msg,
      image,
      timestamp: new Date().toISOString(),
    },
  ]);

  if (error) return alert(error.message);

  document.getElementById("message").value = "";
  document.getElementById("imageInput").value = "";

  displayPendingMessages();

  output.textContent = "message sent for approval, thank you baby!";
  setTimeout(() => {
    output.textContent = "";
  }, 4000);
}

// ===================== PENDING MESSAGES =====================
async function displayPendingMessages() {
  if (!isOwner) return;

  const { data } = await client.from("pendingMessages").select("*");

  const box = document.getElementById("pendingList");
  box.innerHTML = "";

  (data || []).forEach((m) => {
    const formattedTimestamp = formatDateTime(m.timestamp);

    const div = document.createElement("div");

    div.innerHTML = `
      <p>${m.text}</p>
      ${
        m.image
          ? `<a href="${m.image}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:10px; background:#eee; border-radius:8px; margin-top:8px; text-decoration:none; color:#820505; font-weight:bold; max-width:300px; overflow-wrap: break-word;">View attached file</a>`
          : ""
      }
      <br/>
      <small>Sent for approval: ${formattedTimestamp}</small>

      <button onclick="approveMessage('${m.id}')">Approve</button>
      <button onclick="deletePending('${m.id}')">Delete</button>
      <button onclick="openEditPending('${m.id}')">Edit</button>
    `;

    box.appendChild(div);
  });
}

// ===================== DISPLAY MESSAGES =====================
async function displayMessages() {
  const { data } = await client
    .from("anonymousMessages")
    .select("*")
    .order("entryNumber", { ascending: false }); // latest on top

  const box = document.getElementById("messageList");
  box.innerHTML = "";

  if (!data || data.length === 0) {
    box.innerHTML = "<p>There are still no messages, be the first baby!</p>";
    return;
  }

  data.forEach((m) => {
    const div = document.createElement("div");
    const formattedTimestamp = formatDateTime(m.timestamp);

    div.innerHTML = `
      <div>
        <b>baby #${m.entryNumber}</b>
        <small style="font-size:12px; color:#555;">Sent for approval: ${formattedTimestamp}</small>
      </div>
      <p>${m.text}</p>
      ${
        m.image
          ? `<a href="${m.image}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:10px; background:#eee; border-radius:8px; margin-top:8px; text-decoration:none; color:#820505; font-weight:bold; max-width:300px; overflow-wrap: break-word;">View attached file</a>`
          : ""
      }

      ${
        isOwner
          ? `
        <button onclick="openEditPublished('${m.id}')">Edit</button>
        <button onclick="deleteMessage('${m.id}')">Delete</button>
      `
          : ""
      }

      <div style="font-size:12px; margin-left:10px">
        ${(m.replies || [])
          .map((r, i) => {
            const replyTimestamp = r.timestamp ? formatDateTime(r.timestamp) : "";
            return `
                <div>
                  <small><b>reply baby #${i + 1}</b></small><br/>
                  <small>${r.text}</small><br/>
                  <small style="color:#555;">Sent for approval: ${replyTimestamp}</small>

                  ${
                    isOwner
                      ? `
                    <button onclick="editPublishedReply('${m.id}', ${i})">Edit</button>
                    <button onclick="deletePublishedReply('${m.id}', ${i})">Delete</button>
                  `
                      : ""
                  }
                </div>
              `;
          })
          .join("")}
      </div>

      <form onsubmit="submitReply(event, ${m.entryNumber})">
        <input name="reply" placeholder="Reply..." required />
        <button>Send</button>
      </form>
    `;

    box.appendChild(div);
  });
}

// ===================== DISPLAY PENDING MESSAGES =====================
async function displayPendingMessages() {
  if (!isOwner) return;

  const { data } = await client.from("pendingMessages").select("*");

  const box = document.getElementById("pendingList");
  box.innerHTML = "";

  (data || []).forEach((m) => {
    const formattedTimestamp = formatDateTime(m.timestamp);

    const div = document.createElement("div");

    div.innerHTML = `
      <p>${m.text}</p>
      ${
        m.image
          ? `<img src="${m.image}" alt="attached file" style="max-width:100%; margin-top:8px; border-radius:8px; cursor:pointer;" onclick="window.open('${m.image}', '_blank')">`
          : ""
      }
      <br/>
      <small>Sent for approval: ${formattedTimestamp}</small>

      <button onclick="approveMessage('${m.id}')">Approve</button>
      <button onclick="deletePending('${m.id}')">Delete</button>
      <button onclick="openEditPending('${m.id}')">Edit</button>
    `;

    box.appendChild(div);
  });
}

// ===================== DISPLAY PUBLISHED MESSAGES =====================
async function displayMessages() {
  const { data } = await client
    .from("anonymousMessages")
    .select("*")
    .order("entryNumber", { ascending: false }); // latest on top

  const box = document.getElementById("messageList");
  box.innerHTML = "";

  if (!data || data.length === 0) {
    box.innerHTML = "<p>There are still no messages, be the first baby!</p>";
    return;
  }

  data.forEach((m) => {
    const div = document.createElement("div");
    const formattedTimestamp = formatDateTime(m.timestamp);

    div.innerHTML = `
      <div>
        <b>baby #${m.entryNumber}</b>
        <small style="font-size:12px; color:#555;">Sent for approval: ${formattedTimestamp}</small>
      </div>
      <p>${m.text}</p>
      ${
        m.image
          ? `<img src="${m.image}" alt="attached file" style="max-width:100%; margin-top:8px; border-radius:8px; cursor:pointer;" onclick="window.open('${m.image}', '_blank')">`
          : ""
      }

      ${
        isOwner
          ? `
        <button onclick="openEditPublished('${m.id}')">Edit</button>
        <button onclick="deleteMessage('${m.id}')">Delete</button>
      `
          : ""
      }

      <div style="font-size:12px; margin-left:10px">
        ${(m.replies || [])
          .map((r, i) => {
            const replyTimestamp = r.timestamp ? formatDateTime(r.timestamp) : "";
            return `
                <div>
                  <small><b>reply baby #${i + 1}</b></small><br/>
                  <small>${r.text}</small><br/>
                  <small style="color:#555;">Sent for approval: ${replyTimestamp}</small>

                  ${
                    isOwner
                      ? `
                    <button onclick="editPublishedReply('${m.id}', ${i})">Edit</button>
                    <button onclick="deletePublishedReply('${m.id}', ${i})">Delete</button>
                  `
                      : ""
                  }
                </div>
              `;
          })
          .join("")}
      </div>

      <form onsubmit="submitReply(event, ${m.entryNumber})">
        <input name="reply" placeholder="Reply..." required />
        <button>Send</button>
      </form>
    `;

    box.appendChild(div);
  });
}


// ===================== GLOBALS =====================
window.sendLetter = sendLetter;
window.approveMessage = approveMessage;
window.deleteMessage = deleteMessage;
window.submitReply = submitReply;
window.displayMessages = displayMessages;
window.displayPendingMessages = displayPendingMessages;
window.displayPendingReplies = displayPendingReplies;
window.deletePending = deletePending;
window.deleteReply = deleteReply;
window.deletePublishedReply = deletePublishedReply;
window.openEditPending = openEditPending;
window.openEditReply = openEditReply;
window.openEditPublished = openEditPublished;
window.editPublishedReply = editPublishedReply;
