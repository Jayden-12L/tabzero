import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAfn3fgRWN0Pu5pTcotr9cNxBvlRA-6QYw",
  authDomain: "tabzero-b2d9f.firebaseapp.com",
  projectId: "tabzero-b2d9f",
  storageBucket: "tabzero-b2d9f.firebasestorage.app",
  messagingSenderId: "672617552879",
  appId: "1:672617552879:web:ab5c5dd62180be1704f41a",
  measurementId: "G-HYMJWGRB18"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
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
  $("save-button").disabled = false;
}

async function loadLibrary(user) {
  const ref = doc(db, "users", user.uid, "library", "main");
  const snap = await getDoc(ref);

  if (snap.exists()) {
    const cloud = snap.data();
    library = {
      links: Array.isArray(cloud.links) ? cloud.links : [],
      collections: Array.isArray(cloud.collections) ? cloud.collections : [],
      deletedLinks: Array.isArray(cloud.deletedLinks) ? cloud.deletedLinks : []
    };
  } else {
    library = { links: [], collections: [], deletedLinks: [] };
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

function renderSignedIn(user) {
  $("auth-view").hidden = true;
  $("save-view").hidden = false;
  $("account-label").textContent = user.email || "Signed in";
}

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user) {
    $("auth-view").hidden = false;
    $("save-view").hidden = true;
    return;
  }

  renderSignedIn(user);
  try {
    await loadLibrary(user);
  } catch (error) {
    console.error(error);
    showStatus("Couldn't load your library. Check your connection and reopen the extension.", "error");
  }
});

$("auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("sign-in");
  const error = $("auth-error");
  button.disabled = true;
  button.textContent = "Signing in…";
  error.hidden = true;

  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (err) {
    error.textContent = err.code === "auth/invalid-credential"
      ? "That email or password doesn't look right."
      : err.code === "auth/too-many-requests"
        ? "Too many attempts. Try again later."
        : err.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});

$("sign-out").addEventListener("click", () => signOut(auth));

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
      throw new Error("You've already saved this link.");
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
    const ref = doc(db, "users", currentUser.uid, "library", "main");
    await setDoc(ref, {
      links: library.links,
      collections: library.collections,
      deletedLinks: library.deletedLinks,
      updatedAt: new Date().toISOString()
    });

    $("note").value = "";
    showStatus("Saved! It's now in your TabZero library.", "success");
    button.textContent = "Saved ✓";
  } catch (error) {
    console.error(error);
    showStatus(error.message || "Couldn't save this page. Try again.", "error");
    button.textContent = "Save to TabZero →";
  } finally {
    button.disabled = false;
    if (button.textContent === "Saving…") button.textContent = "Save to TabZero →";
  }
});

getCurrentTab().catch(error => {
  console.error(error);
  $("page-title").textContent = "Couldn't read this tab";
  $("page-url").textContent = "Close and reopen the extension.";
  $("save-button").disabled = true;
});
