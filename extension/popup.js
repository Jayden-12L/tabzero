const API_KEY = "AIzaSyAfn3fgRWN0Pu5pTcotr9cNxBvlRA-6QYw";
const PROJECT_ID = "tabzero-b2d9f";

const $ = id => document.getElementById(id);
let currentTab = null;
let currentUser = null;
let library = { links: [], collections: [], deletedLinks: [] };

function showStatus(message, type = "") {
  $("save-status").textContent = message;
  $("save-status").className = "status" + (type ? " " + type : "");
}

function getDomain(url) {
  try {
    const host = new URL(url).hostname;
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return "website";
  }
}

async function firebaseRequest(url, options = {}) {
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result.error?.message || "Something went wrong. Please try again.";
    throw new Error(message);
  }
  return result;
}

async function signIn(email, password) {
  const result = await firebaseRequest(
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + API_KEY,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );

  currentUser = {
    uid: result.localId,
    email: result.email,
    idToken: result.idToken,
    refreshToken: result.refreshToken
  };
  await chrome.storage.local.set({ tabzeroRefreshToken: result.refreshToken });
  return currentUser;
}

async function refreshSession() {
  const stored = await chrome.storage.local.get("tabzeroRefreshToken");
  if (!stored.tabzeroRefreshToken) return null;

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: stored.tabzeroRefreshToken
  });

  try {
    const result = await firebaseRequest(
      "https://securetoken.googleapis.com/v1/token?key=" + API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
      }
    );
    currentUser = {
      uid: result.user_id,
      email: result.email || "",
      idToken: result.id_token,
      refreshToken: result.refresh_token
    };
    await chrome.storage.local.set({ tabzeroRefreshToken: result.refresh_token });
    return currentUser;
  } catch (error) {
    await chrome.storage.local.remove("tabzeroRefreshToken");
    currentUser = null;
    return null;
  }
}

function decodeValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("nullValue" in value) return null;
  if (value.arrayValue) return (value.arrayValue.values || []).map(decodeValue);
  if (value.mapValue) return decodeFields(value.mapValue.fields || {});
  return null;
}

function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: "NULL_VALUE" };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  return { stringValue: String(value) };
}

function encodeFields(object) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, encodeValue(value)]));
}

function documentUrl() {
  return "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
    "/databases/(default)/documents/users/" + encodeURIComponent(currentUser.uid) + "/library/main";
}

async function loadLibrary() {
  const response = await fetch(documentUrl(), {
    headers: { Authorization: "Bearer " + currentUser.idToken }
  });

  if (response.status === 404) {
    library = { links: [], collections: [], deletedLinks: [] };
  } else {
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || "Couldn't load your TabZero library.");
    const fields = decodeFields(result.fields || {});
    library = {
      links: Array.isArray(fields.links) ? fields.links : [],
      collections: Array.isArray(fields.collections) ? fields.collections : [],
      deletedLinks: Array.isArray(fields.deletedLinks) ? fields.deletedLinks : []
    };
  }

  const select = $("collection");
  select.innerHTML = '<option value="">No collection</option>';
  library.collections.forEach(collection => {
    const option = document.createElement("option");
    option.value = collection.id;
    option.textContent = collection.name;
    select.append(option);
  });
}

async function saveLibrary() {
  const mask = new URLSearchParams();
  ["links", "collections", "deletedLinks", "updatedAt"].forEach(field => mask.append("updateMask.fieldPaths", field));

  await firebaseRequest(documentUrl() + "?" + mask.toString(), {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + currentUser.idToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      fields: encodeFields({
        links: library.links,
        collections: library.collections,
        deletedLinks: library.deletedLinks,
        updatedAt: new Date().toISOString()
      })
    })
  });
}

async function getPageMetadata(url) {
  try {
    const response = await fetch("https://api.microlink.io/?url=" + encodeURIComponent(url));
    if (!response.ok) return {};
    const result = await response.json();
    if (result.status !== "success" || !result.data) return {};
    const m = result.data;
    return {
      title: m.title || "",
      description: m.description || "",
      image: m.image?.url || "",
      favicon: m.logo?.url || ("https://www.google.com/s2/favicons?domain=" + encodeURIComponent(new URL(url).hostname) + "&sz=64")
    };
  } catch {
    return {};
  }
}

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  currentTab = tab || null;

  if (!currentTab?.url || !/^https?:\/\//i.test(currentTab.url)) {
    $("page-title").textContent = "This page can't be saved";
    $("page-url").textContent = "Open a regular website and try again.";
    $("site-icon").textContent = "!";
    $("save-button").disabled = true;
    return;
  }

  $("page-title").textContent = currentTab.title || getDomain(currentTab.url);
  $("page-url").textContent = currentTab.url;
  $("site-icon").textContent = getDomain(currentTab.url).charAt(0).toUpperCase();
}

function showSignedIn() {
  $("auth-view").hidden = true;
  $("save-view").hidden = false;
  $("account-label").textContent = currentUser.email || "Signed in";
}

$("auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("sign-in");
  const error = $("auth-error");
  button.disabled = true;
  button.textContent = "Signing in…";
  error.hidden = true;

  try {
    await signIn($("email").value.trim(), $("password").value);
    showSignedIn();
    await loadLibrary();
    if (currentTab?.url && /^https?:\/\//i.test(currentTab.url)) $("save-button").disabled = false;
  } catch (err) {
    error.textContent = err.message.includes("INVALID_LOGIN_CREDENTIALS")
      ? "That email or password doesn't look right."
      : err.message;
    error.hidden = false;
    currentUser = null;
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});

$("sign-out").addEventListener("click", async () => {
  await chrome.storage.local.remove("tabzeroRefreshToken");
  currentUser = null;
  $("save-view").hidden = true;
  $("auth-view").hidden = false;
  $("password").value = "";
});

$("save-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser || !currentTab?.url || !/^https?:\/\//i.test(currentTab.url)) return;

  const button = $("save-button");
  button.disabled = true;
  button.textContent = "Saving…";
  showStatus("");

  try {
    const url = currentTab.url.trim();
    if (library.links.some(link => (link.url || "").toLowerCase() === url.toLowerCase())) {
      showStatus("Already saved in your TabZero library.", "success");
      button.textContent = "Already saved ✓";
      button.disabled = true;
      return;
    }

    const metadata = await getPageMetadata(url);
    const link = {
      id: Date.now().toString() + Math.random().toString(16).slice(2),
      url,
      title: currentTab.title || metadata.title || getDomain(url),
      description: metadata.description || "",
      image: metadata.image || "",
      favicon: metadata.favicon || ("https://www.google.com/s2/favicons?domain=" + encodeURIComponent(new URL(url).hostname) + "&sz=64"),
      note: $("note").value.trim(),
      collectionId: $("collection").value,
      favorite: false,
      createdAt: new Date().toISOString()
    };

    library.links.unshift(link);
    try {
      await saveLibrary();
    } catch (error) {
      library.links = library.links.filter(saved => saved.id !== link.id);
      throw error;
    }

    $("note").value = "";
    showStatus("Saved! It's now in your TabZero library.", "success");
    button.textContent = "Saved ✓";
  } catch (error) {
    console.error(error);
    showStatus(error.message || "Couldn't save this page. Try again.", "error");
    button.textContent = "Save to TabZero →";
  } finally {
    if (button.textContent !== "Already saved ✓") button.disabled = false;
  }
});

async function start() {
  // Show a usable screen immediately. If tab access fails on a particular
  // Windows/Chrome setup, the popup should still display the sign-in form.
  $("auth-view").hidden = false;
  $("save-view").hidden = true;

  try {
    await getCurrentTab();
  } catch (error) {
    console.error("TabZero couldn't read the active tab:", error);
    currentTab = null;
    $("page-title").textContent = "Open a webpage to save";
    $("page-url").textContent = "TabZero couldn't read this tab.";
    $("site-icon").textContent = "T";
    $("save-button").disabled = true;
  }

  let user = null;
  try {
    user = await refreshSession();
  } catch (error) {
    console.error("TabZero couldn't restore the saved session:", error);
  }

  if (!user) {
    $("auth-view").hidden = false;
    $("save-view").hidden = true;
    return;
  }

  showSignedIn();
  $("save-button").disabled = true;
  try {
    await loadLibrary();
    if (currentTab?.url && /^https?:\\/\\//i.test(currentTab.url)) $("save-button").disabled = false;
  } catch (error) {
    console.error(error);
    showStatus("Couldn't load your library. Check your connection and reopen the extension.", "error");
  }
}

start().catch(error => {
  console.error(error);
  $("page-title").textContent = "Couldn't open TabZero";
  $("page-url").textContent = "Close and reopen the extension.";
  $("save-button").disabled = true;
});
