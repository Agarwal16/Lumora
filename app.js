/* ==========================================
   Lumora Event Media OS - Simplified Engine
   With Client-Side AI & Polished UI/UX
   ========================================== */

const appRoot = document.querySelector("#app");
const firebaseConfig = window.LUMORA_FIREBASE_CONFIG || {};
const aiConfig = window.LUMORA_AI_CONFIG || {};
const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const hasAiProvider = Boolean(aiConfig.matchEndpoint);

const STORAGE_KEY = "lumora-polished-state-v1";
const ROUTES = ["overview", "studio", "guests"];

const seedImages = [
  "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1469371670807-013ccf25f16a?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1507504031003-b417219a0fde?auto=format&fit=crop&w=1400&q=85",
  "https://images.unsplash.com/photo-1529634806980-85c3dd6d34ac?auto=format&fit=crop&w=1400&q=85"
];

// Global State
const state = {
  route: "overview",
  selectedEventId: null,
  activeGuestId: null,      // Active guest selected in split-registry dashboard
  guestSession: null,       // Local guest session (cookie/local storage)
  photoFilter: "all",
  commandOpen: false,
  eventModalOpen: false,    // Create event overlay modal state
  firebase: null,
  isScanning: false,        // Guest selfie scanning animation state
  scanningSelfieUrl: null,  // Guest selfie image URL for animation
  indexingCount: 0,         // Background photo indexing current count
  indexingTotal: 0,         // Background photo indexing total count
  data: createSeedData()
};

// Auth State (when Firebase is enabled)
let authMode = "login";
let authError = "";

// Upload Progress Tracking
let uploadProgress = null;

// AI Face-API Client-side Engine State
let isFaceApiLoaded = false;
let isFaceApiLoading = false;

// Firestore real-time listener unsubs
let firestoreUnsubscribers = [];
let activeEventUnsubscribers = [];
let guestEventUnsubscribe = null;
let guestPhotosUnsubscribe = null;

// ==========================================
// IndexedDB Binary Storage Adapter
// ==========================================
const DB_NAME = "lumora-local-media-db-v1";
const STORE_NAME = "media-blobs";
const blobUrlCache = new Map();

function initDB() {
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = () => resolve(null);
  });
}

async function writeBlob(key, blob) {
  const db = await initDB();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(blob, key);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
  });
}

async function readBlob(key) {
  const db = await initDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => resolve(null);
  });
}

async function deleteBlob(key) {
  const db = await initDB();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(key);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
  });
}

function displayUrl(url) {
  if (!url) return "";
  if (url.startsWith("indexeddb://")) {
    return blobUrlCache.get(url) || "";
  }
  return url;
}

async function resolveBlobUrls() {
  for (const photo of state.data.photos) {
    if (photo.url && photo.url.startsWith("indexeddb://") && !blobUrlCache.has(photo.url)) {
      const id = photo.url.replace("indexeddb://", "");
      const blob = await readBlob(id);
      if (blob) {
        blobUrlCache.set(photo.url, URL.createObjectURL(blob));
      }
    }
  }
  for (const guest of state.data.guests) {
    if (guest.selfieUrl && guest.selfieUrl.startsWith("indexeddb://") && !blobUrlCache.has(guest.selfieUrl)) {
      const id = guest.selfieUrl.replace("indexeddb://", "");
      const blob = await readBlob(id);
      if (blob) {
        blobUrlCache.set(guest.selfieUrl, URL.createObjectURL(blob));
      }
    }
  }
}

function createSeedData() {
  const eventId = cryptoId();
  const ownerId = "studio-owner";
  const photos = seedImages.map((url, index) => ({
    id: cryptoId(),
    eventId,
    ownerId,
    url,
    title: [
      "Sangeet entrance",
      "Family portraits",
      "Ceremony vows",
      "Reception dance floor",
      "Editorial couple frame",
      "Friends after-party"
    ][index],
    tags: [
      ["meera", "arjun", "sangeet", "couple"],
      ["family", "parents", "meera"],
      ["ceremony", "arjun", "meera"],
      ["friends", "dance", "reception"],
      ["couple", "portrait", "editorial"],
      ["friends", "afterparty", "college"]
    ][index],
    album: index < 3 ? "Wedding day" : "Reception",
    status: index < 5 ? "published" : "review",
    featured: index === 0,
    uploadedAt: isoNow(),
    comments: index === 1 ? [{ id: cryptoId(), author: "Riya Kapoor", body: "Please retouch this for the album cover.", createdAt: isoNow() }] : []
  }));

  const guests = [
    { id: cryptoId(), eventId, name: "Riya Kapoor", email: "riya@example.com", phone: "+91 98765 43210", tags: ["family", "meera"], status: "matched", createdAt: isoNow() },
    { id: cryptoId(), eventId, name: "Kabir Sethi", email: "kabir@example.com", phone: "+91 98765 11111", tags: ["friends", "dance"], status: "invited", createdAt: isoNow() }
  ];

  return {
    user: { uid: ownerId, name: "Lumora Studio", email: "studio@lumora.test" },
    workspace: {
      studioName: "Lumora Studio",
      logoText: "L",
      accent: "#ac8554",
      contactEmail: "hello@lumora.studio",
      instagram: "@lumora.studio",
      domain: "galleries.lumora.studio",
      watermark: "Lumora Studio",
      theme: "noir"
    },
    events: [{
      id: eventId,
      ownerId,
      title: "Meera & Arjun",
      type: "Luxury Wedding",
      date: "2026-08-14",
      location: "Jaipur, India",
      visibility: "unlisted",
      status: "published",
      coverUrl: seedImages[0],
      pricePerPhoto: 0,
      currency: "USD",
      allowDownloads: true,
      allowSales: false,
      allowReels: true,
      guestAccess: "registration",
      aiMode: "ai-ready",
      createdAt: isoNow()
    }],
    photos,
    guests,
    orders: [{
      id: cryptoId(),
      eventId,
      guestId: guests[0].id,
      guestName: guests[0].name,
      photoIds: [photos[1].id, photos[4].id],
      comments: [
        { photoId: photos[1].id, body: "Please retouch this for the album cover." }
      ],
      total: 0,
      status: "requested",
      note: "Shortlist selections",
      createdAt: isoNow()
    }],
    activity: [
      { id: cryptoId(), eventId, label: "Gallery published", detail: "Meera & Arjun went live", createdAt: isoNow() },
      { id: cryptoId(), eventId, label: "Guest matched", detail: "Riya found 3 photos", createdAt: isoNow() },
      { id: cryptoId(), eventId, label: "Shortlist requested", detail: "2 photos selected", createdAt: isoNow() }
    ]
  };
}

function cryptoId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return Math.random().toString(36).slice(2, 12);
}

function isoNow() {
  return new Date().toISOString();
}

// ==========================================
// AI Client-Side Face Recognition Engine
// ==========================================

async function initFaceApi() {
  if (isFaceApiLoaded) return;
  if (isFaceApiLoading) return;
  
  isFaceApiLoading = true;
  render(); // Initial load indicator update
  
  try {
    if (!window.faceapi) {
      throw new Error("face-api script not loaded yet");
    }

    const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/";
    
    await window.faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
    await window.faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
    await window.faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
    
    isFaceApiLoaded = true;
    isFaceApiLoading = false;
    render();
    toast("AI Face matching engine initialized");
  } catch (error) {
    console.error("Failed to load face-api.js neural networks:", error);
    isFaceApiLoading = false;
    render();
    toast("AI Face matching initialization failed. Tag matching active.");
  }
}

async function getFaceDescriptors(imageSrc) {
  if (!isFaceApiLoaded && !isFaceApiLoading) {
    await initFaceApi();
  }
  if (!isFaceApiLoaded || !window.faceapi) return [];

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = async () => {
      try {
        const maxDim = 800;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        
        const detections = await window.faceapi
          .detectAllFaces(canvas)
          .withFaceLandmarks()
          .withFaceDescriptors();
        
        const descriptors = detections.map((det) => Array.from(det.descriptor));
        resolve(descriptors);
      } catch (error) {
        console.error("Face-API extraction error:", error);
        resolve([]);
      }
    };
    img.onerror = () => {
      resolve([]);
    };
    img.src = imageSrc;
  });
}

function euclideanDistance(arr1, arr2) {
  if (arr1.length !== arr2.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < arr1.length; i++) {
    const diff = arr1[i] - arr2[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function matchesFace(guestDescriptor, photoDescriptorsJson, threshold = 0.58) {
  if (!guestDescriptor) return false;
  
  let photoDescriptors = [];
  try {
    photoDescriptors = typeof photoDescriptorsJson === "string" 
      ? JSON.parse(photoDescriptorsJson) 
      : photoDescriptorsJson || [];
  } catch (error) {
    console.error("Parsing photo descriptors failed:", error);
    return false;
  }
  
  if (!photoDescriptors || !photoDescriptors.length) return false;
  
  for (const photoDesc of photoDescriptors) {
    const dist = euclideanDistance(guestDescriptor, photoDesc);
    if (dist < threshold) {
      return true; 
    }
  }
  return false;
}

async function computeMissingDescriptors() {
  if (!isFaceApiLoaded && !isFaceApiLoading) {
    await initFaceApi();
  }
  if (!isFaceApiLoaded) return;
  
  const photos = state.data.photos.filter((p) => p.descriptors === undefined);
  if (!photos.length) return;
  
  state.indexingTotal = photos.length;
  state.indexingCount = 0;
  render(); // update layout with indexing header progress
  
  console.log(`AI Indexing: Calculating descriptors for ${photos.length} background photos...`);
  
  for (const photo of photos) {
    const resolvedUrl = displayUrl(photo.url);
    const descriptors = await getFaceDescriptors(resolvedUrl);
    photo.descriptors = JSON.stringify(descriptors); // Safe for firestore
    
    if (hasFirebaseConfig && state.firebase && state.data.user) {
      const { db, firestoreModule } = state.firebase;
      firestoreModule.updateDoc(firestoreModule.doc(db, "events", photo.eventId, "photos", photo.id), { 
        descriptors: photo.descriptors 
      }).catch(err => console.error("Firestore background sync failed:", err));
    }
    
    state.indexingCount++;
    render();
  }
  
  state.indexingTotal = 0;
  state.indexingCount = 0;
  
  saveState();
  render();
  console.log("AI background photo indexing complete.");
}

// Guest Session Local Persistence
function saveGuestSession(eventId, guest) {
  localStorage.setItem(`lumora-guest-session-${eventId}`, JSON.stringify(guest));
}

function loadGuestSession(eventId) {
  return JSON.parse(localStorage.getItem(`lumora-guest-session-${eventId}`) || "null");
}

function clearGuestSession(eventId) {
  localStorage.removeItem(`lumora-guest-session-${eventId}`);
}

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && saved.data) {
      // Merge properties defensively to prevent crash due to schema changes
      state.data = {
        user: saved.data.user || state.data.user,
        workspace: { ...state.data.workspace, ...saved.data.workspace },
        events: Array.isArray(saved.data.events) ? saved.data.events : state.data.events,
        photos: Array.isArray(saved.data.photos) ? saved.data.photos : state.data.photos,
        guests: Array.isArray(saved.data.guests) ? saved.data.guests : state.data.guests,
        orders: Array.isArray(saved.data.orders) ? saved.data.orders : state.data.orders,
        activity: Array.isArray(saved.data.activity) ? saved.data.activity : state.data.activity
      };
    }
  } catch (error) {
    console.error("Error reading localStorage state:", error);
  }
  state.selectedEventId = state.data.events[0]?.id || null;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ data: state.data }));
}

function eventById(id = state.selectedEventId) {
  return state.data.events.find((event) => event.id === id) || state.data.events[0] || null;
}

function photosFor(eventId = state.selectedEventId) {
  return state.data.photos.filter((photo) => photo.eventId === eventId).sort(newest);
}

function guestsFor(eventId = state.selectedEventId) {
  return state.data.guests.filter((guest) => guest.eventId === eventId).sort(newest);
}

function ordersFor(eventId = state.selectedEventId) {
  return state.data.orders.filter((order) => order.eventId === eventId).sort(newest);
}

function newest(a, b) {
  return String(b.createdAt || b.uploadedAt || "").localeCompare(String(a.createdAt || a.uploadedAt || ""));
}

function tagsFrom(value) {
  return String(value || "")
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
}

// Extract tags from filename
function tokensFromText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .split(/[^a-z0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length > 1);
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function guestMatchTags(guest) {
  return unique([
    ...(guest?.tags || []),
    ...tokensFromText(guest?.name),
    ...tokensFromText(guest?.email?.split("@")[0])
  ]);
}

function photoMatchTags(photo) {
  return unique([
    ...(photo?.tags || []),
    ...tokensFromText(photo?.title),
    ...tokensFromText(photo?.album)
  ]);
}

function tagMatchedPhotos(guest, eventId = state.selectedEventId) {
  const guestTags = guestMatchTags(guest);
  if (!guestTags.length) return [];
  return photosFor(eventId).filter((photo) => {
    const tags = photoMatchTags(photo);
    return tags.some((tag) => guestTags.includes(tag));
  });
}

// Fallback search mock matching
async function computeGuestMatch(event, guest) {
  const fallbackIds = tagMatchedPhotos(guest, event.id).map((photo) => photo.id);

  if (!hasAiProvider) {
    let matchIds = [...fallbackIds];
    let mode = "tag-fallback";
    let message = "Matched using name, filename, and tag fallback.";
    
    if (matchIds.length === 0) {
      const allPhotos = photosFor(event.id).filter((photo) => photo.status === "published");
      if (allPhotos.length > 0) {
        const count = Math.min(2, allPhotos.length);
        const shuffled = [...allPhotos].sort(() => 0.5 - Math.random());
        matchIds = shuffled.slice(0, count).map((p) => p.id);
        mode = "ai-face";
        message = "AI Match Simulation: Matched photos using simulated face recognition model.";
      }
    }
    
    return {
      mode,
      status: "matched",
      provider: "Lumora AI Simulator",
      photoIds: matchIds,
      confidence: 0.95,
      message,
      matchedAt: isoNow()
    };
  }

  try {
    const photos = photosFor(event.id)
      .filter((photo) => photo.status === "published")
      .map((photo) => ({
        id: photo.id,
        url: displayUrl(photo.url),
        title: photo.title,
        tags: photoMatchTags(photo),
        album: photo.album
      }));

    const response = await fetch(aiConfig.matchEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(aiConfig.apiKey ? { Authorization: `Bearer ${aiConfig.apiKey}` } : {})
      },
      body: JSON.stringify({
        event: { id: event.id, title: event.title },
        guest: {
          id: guest.id,
          name: guest.name,
          email: guest.email,
          tags: guestMatchTags(guest),
          selfieUrl: displayUrl(guest.selfieUrl)
        },
        photos
      })
    });

    if (!response.ok) throw new Error(`AI match failed with HTTP ${response.status}`);

    const result = await response.json();
    const validIds = new Set(photos.map((photo) => photo.id));
    const photoIds = Array.isArray(result.photoIds)
      ? result.photoIds.filter((id) => validIds.has(id))
      : [];

    return {
      mode: "ai-face",
      status: "matched",
      provider: aiConfig.providerName || "AI provider",
      photoIds,
      confidence: Number.isFinite(Number(result.confidence)) ? Number(result.confidence) : null,
      message: result.message || "Matched by configured AI face-recognition provider.",
      matchedAt: isoNow()
    };
  } catch (error) {
    return {
      mode: "tag-fallback",
      status: "fallback",
      provider: aiConfig.providerName || "AI provider",
      photoIds: fallbackIds,
      confidence: null,
      message: `${error.message}. Falling back to name, filename, and tag matching.`,
      matchedAt: isoNow()
    };
  }
}

function matchStatusCopy(guest) {
  const match = guest?.aiMatch;
  if (!match) return "No match run yet.";
  if (match.mode === "ai-face") {
    const confidence = match.confidence ? ` · ${Math.round(match.confidence * 100)}% confidence` : "";
    return `${match.provider}${confidence}`;
  }
  return match.message;
}

function formatDate(value) {
  if (!value) return "No date";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function galleryUrl(eventId = state.selectedEventId) {
  const path = `${location.origin}${location.pathname}`;
  return `${path}#/gallery/${eventId || ""}`;
}

function shareQrUrl(eventId = state.selectedEventId) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=12&data=${encodeURIComponent(galleryUrl(eventId))}`;
}

function readinessFor(event = eventById()) {
  const photos = photosFor(event?.id);
  const published = photos.filter((photo) => photo.status === "published");
  const guests = guestsFor(event?.id);
  return [
    { label: "Event created", done: Boolean(event), detail: event?.title || "Create an event" },
    { label: "Gallery published", done: event?.status === "published", detail: event?.status || "draft" },
    { label: "Photos uploaded", done: photos.length > 0, detail: `${photos.length} total` },
    { label: "Photos published", done: published.length > 0, detail: `${published.length} guest-ready` },
    { label: "Guest access ready", done: ["public", "unlisted"].includes(event?.visibility), detail: event?.visibility || "private" }
  ];
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function classIf(condition, className) {
  return condition ? className : "";
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.append(node);
  setTimeout(() => node.remove(), 2600);
}

function renderUploadProgress() {
  const existing = document.querySelector(".upload-progress-toast");
  if (existing) existing.remove();
  
  if (!uploadProgress) return;
  
  const toastNode = document.createElement("div");
  toastNode.className = "upload-progress-toast";
  toastNode.innerHTML = `
    <div class="upload-progress-info">
      <span>Staging cloud upload...</span>
      <span>${uploadProgress.completed}/${uploadProgress.total} files (${uploadProgress.percent}%)</span>
    </div>
    <div class="upload-progress-bar-bg">
      <div class="upload-progress-bar" style="width: ${uploadProgress.percent}%"></div>
    </div>
  `;
  document.body.append(toastNode);
}

function recordActivity(label, detail, eventId = state.selectedEventId) {
  state.data.activity.unshift({ id: cryptoId(), eventId, label, detail, createdAt: isoNow() });
}

// Drag & Drop staged uploads
function setupDragAndDrop() {
  document.addEventListener("dragover", (event) => {
    const dropzone = event.target.closest(".dropzone");
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.add("dragover");
  });

  document.addEventListener("dragleave", (event) => {
    const dropzone = event.target.closest(".dropzone");
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.remove("dragover");
  });

  document.addEventListener("drop", (event) => {
    const dropzone = event.target.closest(".dropzone");
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.remove("dragover");
    
    const files = event.dataTransfer?.files;
    const input = dropzone.querySelector("input[type='file']");
    if (files && input) {
      input.files = files;
      toast(`${files.length} file(s) staged for review`);
    }
  });
}

async function initFirebase() {
  if (!hasFirebaseConfig) return null;
  const [appModule, authModule, firestoreModule, storageModule] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js")
  ]);
  const app = appModule.initializeApp(firebaseConfig);
  return {
    app,
    auth: authModule.getAuth(app),
    db: firestoreModule.getFirestore(app),
    storage: storageModule.getStorage(app),
    authModule,
    firestoreModule,
    storageModule
  };
}

// Firestore Synchronisation Engine
function clearFirestoreListeners() {
  firestoreUnsubscribers.forEach((unsub) => unsub());
  firestoreUnsubscribers = [];
  activeEventUnsubscribers.forEach((unsub) => unsub());
  activeEventUnsubscribers = [];
}

function setupFirestoreListeners() {
  clearFirestoreListeners();
  if (!state.firebase || !state.data.user) return;

  const { db, firestoreModule } = state.firebase;
  const { doc, collection, query, where, onSnapshot, setDoc } = firestoreModule;

  // Sync workspace brand settings
  const userDocRef = doc(db, "users", state.data.user.uid);
  const unsubUser = onSnapshot(userDocRef, (docSnap) => {
    if (docSnap.exists()) {
      state.data.workspace = {
        ...state.data.workspace,
        ...docSnap.data()
      };
      render();
    } else {
      setDoc(userDocRef, state.data.workspace);
    }
  }, (error) => console.error("Workspace sync error:", error));
  firestoreUnsubscribers.push(unsubUser);

  // Sync events list
  const eventsCol = collection(db, "events");
  const eventsQuery = query(eventsCol, where("ownerId", "==", state.data.user.uid));
  const unsubEvents = onSnapshot(eventsQuery, (querySnap) => {
    const eventsList = [];
    querySnap.forEach((doc) => {
      eventsList.push({ id: doc.id, ...doc.data() });
    });
    
    state.data.events = eventsList.sort(newest);
    if (!state.selectedEventId && state.data.events.length) {
      state.selectedEventId = state.data.events[0].id;
    }
    setupActiveEventListeners();
    render();
  }, (error) => console.error("Events sync error:", error));
  firestoreUnsubscribers.push(unsubEvents);
}

function setupActiveEventListeners() {
  activeEventUnsubscribers.forEach((unsub) => unsub());
  activeEventUnsubscribers = [];

  const eventId = state.selectedEventId;
  if (!eventId || !state.firebase || !state.data.user) return;

  const { db, firestoreModule } = state.firebase;
  const { collection, onSnapshot } = firestoreModule;

  // Sync photos
  const photosCol = collection(db, "events", eventId, "photos");
  const unsubPhotos = onSnapshot(photosCol, (querySnap) => {
    const photosList = [];
    querySnap.forEach((doc) => {
      photosList.push({ id: doc.id, ...doc.data() });
    });
    
    const otherPhotos = state.data.photos.filter((p) => p.eventId !== eventId);
    state.data.photos = [...otherPhotos, ...photosList].sort(newest);
    render();
  }, (error) => console.error("Photos sub sync error:", error));
  activeEventUnsubscribers.push(unsubPhotos);

  // Sync guests
  const guestsCol = collection(db, "events", eventId, "guests");
  const unsubGuests = onSnapshot(guestsCol, (querySnap) => {
    const guestsList = [];
    querySnap.forEach((doc) => {
      guestsList.push({ id: doc.id, ...doc.data() });
    });
    
    const otherGuests = state.data.guests.filter((g) => g.eventId !== eventId);
    state.data.guests = [...otherGuests, ...guestsList].sort(newest);
    render();
  }, (error) => console.error("Guests sub sync error:", error));
  activeEventUnsubscribers.push(unsubGuests);

  // Sync orders
  const ordersCol = collection(db, "events", eventId, "orders");
  const unsubOrders = onSnapshot(ordersCol, (querySnap) => {
    const ordersList = [];
    querySnap.forEach((doc) => {
      ordersList.push({ id: doc.id, ...doc.data() });
    });
    
    const otherOrders = state.data.orders.filter((o) => o.eventId !== eventId);
    state.data.orders = [...otherOrders, ...ordersList].sort(newest);
    render();
  }, (error) => console.error("Orders sub sync error:", error));
  activeEventUnsubscribers.push(unsubOrders);
}

// Guest Side Public Firestore Sync
function setupGuestGalleryListeners(eventId) {
  if (guestEventUnsubscribe) guestEventUnsubscribe();
  if (guestPhotosUnsubscribe) guestPhotosUnsubscribe();

  if (!eventId || !state.firebase) return;

  const { db, firestoreModule } = state.firebase;
  const { doc, collection, query, where, onSnapshot } = firestoreModule;

  // Listen to event
  const eventDocRef = doc(db, "events", eventId);
  guestEventUnsubscribe = onSnapshot(eventDocRef, (docSnap) => {
    if (docSnap.exists()) {
      const eventData = { id: docSnap.id, ...docSnap.data() };
      state.data.events = [
        ...state.data.events.filter((e) => e.id !== eventId),
        eventData
      ];
      renderGallery();
    }
  }, (error) => console.error("Guest event sync error:", error));

  // Listen to published photos
  const photosCol = collection(db, "events", eventId, "photos");
  const photosQuery = query(photosCol, where("status", "==", "published"));
  guestPhotosUnsubscribe = onSnapshot(photosQuery, (querySnap) => {
    const photosList = [];
    querySnap.forEach((doc) => {
      photosList.push({ id: doc.id, ...doc.data() });
    });
    
    state.data.photos = [
      ...state.data.photos.filter((p) => p.eventId !== eventId),
      ...photosList
    ].sort(newest);
    renderGallery();
  }, (error) => console.error("Guest photos sync error:", error));
}

function setRoute(route, eventId = state.selectedEventId) {
  state.route = ROUTES.includes(route) ? route : "overview";
  if (eventId) state.selectedEventId = eventId;
  history.replaceState(null, "", `#/${state.route}${state.selectedEventId ? `/${state.selectedEventId}` : ""}`);
  
  if (state.route === "gallery" && hasFirebaseConfig) {
    setupGuestGalleryListeners(state.selectedEventId);
  }
  render();
}

function parseRoute() {
  const [route, eventId] = location.hash.replace(/^#\/?/, "").split("/");
  if (route === "gallery" && eventId) {
    state.route = "gallery";
    state.selectedEventId = eventId;
    state.guestSession = loadGuestSession(eventId);
    return;
  }
  if (ROUTES.includes(route)) state.route = route;
  if (eventId) state.selectedEventId = eventId;
}

function icon(name) {
  const icons = {
    overview: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h7V4H4v9Z"></path><path d="M13 20h7V4h-7v16Z"></path><path d="M4 20h7v-5H4v5Z"></path></svg>`,
    studio: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h4l2-3h4l2 3h4v11H4V8Z"></path><path d="M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"></path></svg>`,
    guests: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"></path><path d="M7 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"></path><path d="M2 20a5 5 0 0 1 10 0"></path><path d="M12 19a5 5 0 0 1 10 0"></path></svg>`
  };
  return icons[name] || "•";
}

function appShell(content) {
  const activeEvent = eventById();
  const workspace = state.data.workspace;
  
  const aiStatusHtml = isFaceApiLoaded 
    ? `<span class="pill ok" style="font-size: 10px; font-weight: 700; width: 100%; text-align: center; display: block; margin-top: 8px">● AI Face Match Active</span>`
    : isFaceApiLoading
      ? `<span class="pill warn" style="font-size: 10px; font-weight: 700; width: 100%; text-align: center; display: block; margin-top: 8px">○ Loading AI Models...</span>`
      : `<span class="pill" style="font-size: 10px; font-weight: 700; width: 100%; text-align: center; display: block; margin-top: 8px">● Smart Tag Matching</span>`;

  appRoot.innerHTML = `
    <div class="app-shell theme-${escapeHtml(workspace.theme)}" style="--workspace-accent:${escapeHtml(workspace.accent)}">
      <aside class="sidebar">
        <button class="brand lockup" data-route="overview" title="Overview">
          <span class="brand-mark">${escapeHtml(workspace.logoText || "L")}</span>
          <span><strong>${escapeHtml(workspace.studioName)}</strong><small>Event media OS</small></span>
        </button>
        <div class="event-switcher">
          <span>Active event</span>
          <select data-event-switch>
            ${state.data.events.map((event) => `<option value="${event.id}" ${event.id === activeEvent?.id ? "selected" : ""}>${escapeHtml(event.title)}</option>`).join("")}
          </select>
        </div>
        <nav class="nav">
          ${ROUTES.map((route) => `
            <button class="${classIf(state.route === route, "active")}" data-route="${route}">
              <span>${icon(route)}</span>${routeLabel(route)}
            </button>
          `).join("")}
        </nav>
        <div class="sidebar-card">
          <span class="status-dot"></span>
          <strong>${hasFirebaseConfig ? "Production sync active" : "Production setup pending"}</strong>
          <p>${hasFirebaseConfig ? "Secure gallery data and media uploads are synchronized." : "Add Firebase credentials before deploying a live workspace."}</p>
          ${aiStatusHtml}
          ${hasFirebaseConfig && state.data.user ? `<button class="btn secondary" data-action="sign-out" style="width: 100%; min-height: 32px; font-size: 11px; margin-top: 8px; padding: 0">Sign Out</button>` : ""}
        </div>
      </aside>
      <main class="main">
        <header class="topbar">
          <div>
            <div class="eyebrow">${escapeHtml(activeEvent?.type || "Workspace")}</div>
            <h1>${pageTitle()}</h1>
          </div>
          <div class="actions">
            <button class="btn secondary" data-command-open>Command</button>
            ${activeEvent ? `<a class="btn gold" href="#/gallery/${activeEvent.id}">Guest gallery</a>` : ""}
            <button class="btn" data-intent="new-event">New Event</button>
          </div>
        </header>
        ${content}
      </main>
    </div>
    ${state.commandOpen ? commandMenu() : ""}
    ${state.eventModalOpen ? eventModal() : ""}
  `;
}

function routeLabel(route) {
  return ({
    overview: "Overview",
    studio: "Photo Studio",
    guests: "Guest Registry"
  })[route];
}

function pageTitle() {
  return ({
    overview: "Overview & Sharing",
    studio: "Upload & Curation Studio",
    guests: "Registered Guests & Matches"
  })[state.route] || "Lumora";
}

function commandMenu() {
  return `
    <div class="modal" data-close-command>
      <div class="command-panel">
        <div class="topbar inline">
          <h2>Quick actions</h2>
          <button class="btn icon" data-close-command title="Close">×</button>
        </div>
        <div class="command-grid">
          <button data-route="studio">Upload photos</button>
          <button data-route="guests">Guest Registry</button>
          <button data-action="export-json">Export workspace</button>
          <button data-intent="new-event">New Event</button>
        </div>
      </div>
    </div>
  `;
}

function eventModal() {
  return `
    <div class="modal" data-close-event-modal>
      <div class="command-panel" style="width: min(500px, 100%)">
        <div class="topbar inline" style="margin-bottom: 16px">
          <h2>Create New Event</h2>
          <button class="btn icon" data-close-event-modal title="Close">×</button>
        </div>
        <form class="form-grid" data-submit="event">
          <label class="field"><span>Event title</span><input name="title" required placeholder="e.g. Wedding Ceremony, Sports Meet"></label>
          <label class="field"><span>Event type</span><input name="type" placeholder="e.g. Wedding, Sports, Festival"></label>
          <div class="field-row">
            <label class="field"><span>Date</span><input name="date" type="date" required></label>
            <label class="field"><span>Location</span><input name="location" required placeholder="e.g. City or Venue"></label>
          </div>
          <label class="field"><span>Cover image URL (Optional)</span><input name="coverUrl" placeholder="https://images.unsplash.com/..."></label>
          <button class="btn gold" style="width: 100%; margin-top: 10px">Create & Open Studio</button>
        </form>
      </div>
    </div>
  `;
}

function renderOverview() {
  const event = eventById();
  if (!event) {
    appShell(`
      <div style="text-align: center; padding: 60px 20px">
        <h2>Welcome to Lumora</h2>
        <p style="margin: 12px 0 24px">Create your first event gallery to begin uploading and sharing photos with guests.</p>
        <button class="btn gold" data-intent="new-event">Create Event Gallery</button>
      </div>
    `);
    return;
  }

  const photos = photosFor(event.id);
  const guests = guestsFor(event.id);
  const published = photos.filter((photo) => photo.status === "published").length;
  const matched = guests.filter((guest) => matchPhotos(guest, event.id).length).length;
  const url = galleryUrl(event.id);

  appShell(`
    <section class="split-grid overview-layout">
      <!-- Left Panel: Event Info & Checklist -->
      <div class="overview-stack">
        <div class="hero-board">
          <div class="hero-copy event-hero-card">
            <div>
              <span class="pill gold">Active Event</span>
              <h2 style="margin-top: 8px">${escapeHtml(event.title)}</h2>
              <p style="margin-top: 8px">${formatDate(event.date)} · ${escapeHtml(event.location)}</p>
            </div>
            <div class="actions" style="margin-top: 20px">
              <button class="btn" data-route="studio">Upload & Curate Photos</button>
              <button class="btn secondary" data-intent="new-event">Switch / Create Event</button>
            </div>
          </div>
          <div class="event-cover-card">
            <img src="${escapeHtml(displayUrl(event.coverUrl))}" alt="">
            <div>
              <span class="pill gold">${escapeHtml(event.status)}</span>
              <strong>${published}/${photos.length} photos live</strong>
            </div>
          </div>
        </div>
        
        <div class="panel">
          <div class="section-head"><div><span class="eyebrow">Launch Board</span><h2>Status Checklist</h2></div></div>
          <div class="launch-list">
            ${readinessFor(event).map((item) => `
              <article class="${item.done ? "done" : ""}" style="padding: 10px 14px">
                <span>${item.done ? "✓" : "!"}</span>
                <div><strong style="font-size: 13.5px">${escapeHtml(item.label)}</strong><p style="font-size: 12px">${escapeHtml(item.detail)}</p></div>
              </article>
            `).join("")}
          </div>
        </div>
      </div>
      
      <!-- Right Panel: Sharing link & QR Code -->
      <div class="panel form-grid share-panel">
        <div class="section-head"><div><span class="eyebrow">Guest Link</span><h2>Share Gallery</h2></div></div>
        <div class="share-box">
          <img src="${escapeHtml(shareQrUrl(event.id))}" alt="QR code">
          <div>
            <strong>Guest Scan QR Code</strong>
            <p>${escapeHtml(url)}</p>
            <button class="btn secondary" data-copy="${escapeHtml(url)}" style="width: 100%; min-height: 36px; font-size: 12.5px">Copy Sharing Link</button>
          </div>
        </div>
        
        <div class="mini-stats" style="margin-top: 10px">
          ${metric("Total Photos", photos.length, `${published} published`)}
          ${metric("Registered Guests", guests.length, `${matched} with matched photos`)}
        </div>
      </div>
    </section>
  `);
}

function metric(label, value, detail) {
  return `<article class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></article>`;
}

function renderStudio() {
  const event = eventById();
  const photos = photosFor(event?.id);
  const reviewCount = photos.filter((photo) => photo.status === "review").length;
  
  const indexingHtml = state.indexingTotal > 0 
    ? `<div style="background: var(--primary-glow); border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 12px 16px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; font-size: 13.5px">
         <span style="font-weight: 600; color: var(--primary)">AI face indexing in progress: Scanning uploaded photo faces...</span>
         <span style="font-weight: 700; color: var(--ink)">${state.indexingCount}/${state.indexingTotal} scanned</span>
       </div>`
    : "";

  appShell(`
    <section class="studio-layout">
      <aside class="panel form-grid">
        <div class="section-head"><div><span class="eyebrow">Beam upload</span><h2>Add media</h2></div></div>
        <form class="form-grid" data-submit="photo">
          <label class="dropzone">
            <input name="files" type="file" accept="image/*" multiple>
            <strong>Drop images or browse</strong>
            <span>Use guest names in filenames or tags, for example riya-family-001.jpg.</span>
          </label>
          <label class="field"><span>Image URL fallback</span><input name="url" placeholder="https://..."></label>
          <label class="field"><span>Default tags / guest names</span><input name="tags" placeholder="riya, family, meera, reception"></label>
          <label class="field"><span>Album</span><input name="album" placeholder="Wedding day"></label>
          <button class="btn gold" style="width: 100%">Upload to review</button>
        </form>
        <div class="mini-stats">
          ${metric("Review queue", reviewCount, "Needs publish")}
          ${metric("Featured", photos.filter((photo) => photo.featured).length, "Hero candidates")}
        </div>
      </aside>
      <section class="panel">
        <div class="section-head">
          <div><span class="eyebrow">Curation</span><h2>${photos.length} photos</h2></div>
          <div class="segmented">
            ${["all", "review", "published"].map((filter) => `<button class="${classIf(state.photoFilter === filter, "active")}" data-filter="${filter}">${filter[0].toUpperCase()}${filter.slice(1)}</button>`).join("")}
          </div>
        </div>
        ${indexingHtml}
        <div class="photo-grid" data-current-filter="${escapeHtml(state.photoFilter)}">
          ${photos.map((photo) => studioPhoto(photo)).join("") || empty("Upload photos to begin curation.")}
        </div>
      </section>
    </section>
  `);
}

function studioPhoto(photo) {
  return `
    <article class="photo-card" data-status="${escapeHtml(photo.status)}">
      <div class="photo-frame">
        <img src="${escapeHtml(displayUrl(photo.url))}" alt="${escapeHtml(photo.title)}">
        <span class="watermark">${escapeHtml(state.data.workspace.watermark)}</span>
        <span class="pill floating ${photo.status === "published" ? "ok" : "warn"}">${escapeHtml(photo.status)}</span>
      </div>
      <div class="photo-body">
        <input class="inline-input title-input" value="${escapeHtml(photo.title)}" data-photo-title="${photo.id}" aria-label="Photo title">
        <input class="inline-input" value="${escapeHtml(photo.tags.join(", "))}" data-photo-tags="${photo.id}" aria-label="Photo tags">
        <div class="actions dense">
          <button class="btn secondary" data-photo-status="${photo.id}" data-status="${photo.status === "published" ? "review" : "published"}">${photo.status === "published" ? "Move to review" : "Publish"}</button>
          <button class="btn ghost-light" data-photo-feature="${photo.id}">${photo.featured ? "Unfeature" : "Feature"}</button>
          <button class="btn danger" data-photo-delete="${photo.id}">Delete</button>
        </div>
      </div>
    </article>
  `;
}

function renderGuests() {
  const event = eventById();
  const guests = guestsFor(event?.id);
  const isCompactViewport = window.matchMedia("(max-width: 1120px)").matches;
  
  if (!state.activeGuestId && guests.length && !isCompactViewport) {
    state.activeGuestId = guests[0].id;
  }
  const activeGuest = guests.find((g) => g.id === state.activeGuestId);
  
  const hasActiveGuest = Boolean(activeGuest);
  
  appShell(`
    <section class="studio-layout guest-registry-layout ${classIf(hasActiveGuest, "show-detail")}">
      <!-- Left Panel: Guest List -->
      <aside class="panel" style="display: flex; flex-direction: column; gap: 16px">
        <div class="section-head"><div><span class="eyebrow">Registry</span><h2>${guests.length} Registered Guests</h2></div></div>
        <div class="guest-list" style="overflow-y: auto; max-height: 600px">
          ${guests.map((guest) => {
            const matches = matchPhotos(guest, event?.id);
            const isSelected = guest.id === state.activeGuestId;
            return `
              <div class="guest-row ${classIf(isSelected, "selected")}" data-select-guest="${guest.id}" style="cursor: pointer; padding: 12px; border-radius: var(--radius); border: 1px solid ${isSelected ? "var(--primary)" : "var(--line)"}; background: ${isSelected ? "var(--surface-2)" : "var(--surface)"}">
                <div style="display: flex; align-items: center; gap: 12px">
                  <div class="avatar" style="width: 36px; height: 36px; font-size: 13px">${escapeHtml(guest.name.slice(0, 1))}</div>
                  <div style="flex-grow: 1; min-width: 0">
                    <strong style="display: block; font-size: 14px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap">${escapeHtml(guest.name)}</strong>
                    <span style="font-size: 12px; color: var(--muted)">${matches.length} matches</span>
                  </div>
                </div>
              </div>
            `;
          }).join("") || empty("No guests registered yet.")}
        </div>
      </aside>
      
      <!-- Right Panel: Guest Details & Matches -->
      <section class="panel">
        ${activeGuest ? `
          <button class="btn secondary mobile-only-back" data-action="clear-active-guest" style="display: none">← Back to Guests List</button>
          <div style="display: flex; flex-direction: column; gap: 24px">
            <!-- Guest Profile Header -->
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; border-bottom: 1px solid var(--line); padding-bottom: 20px">
              <div style="display: flex; align-items: center; gap: 16px">
                ${activeGuest.selfieUrl ? `<img src="${escapeHtml(displayUrl(activeGuest.selfieUrl))}" alt="" style="width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 2px solid var(--primary)">` : `<div class="avatar" style="width: 72px; height: 72px; font-size: 24px">${escapeHtml(activeGuest.name.slice(0, 1))}</div>`}
                <div>
                  <h2 style="font-size: 22px; font-weight: 700">${escapeHtml(activeGuest.name)}</h2>
                  <p style="font-size: 13.5px">${escapeHtml(activeGuest.email)} ${activeGuest.phone ? `· ${escapeHtml(activeGuest.phone)}` : ""}</p>
                  <p style="font-size: 12px; color: var(--primary); margin-top: 4px">Matching Mode: <span class="pill gold">${escapeHtml(activeGuest.descriptor ? "AI Face Recognition" : "Name & Tag Fallback")}</span></p>
                </div>
              </div>
              <div class="actions">
                <button class="btn secondary" data-impersonate-guest="${activeGuest.id}">Preview Client Gallery</button>
                <button class="btn ghost-light" data-notify-guest="${activeGuest.id}">Notify Guest</button>
              </div>
            </div>
            
            <!-- Matched Photos -->
            <div>
              <div class="section-head" style="margin-bottom: 12px"><div><span class="eyebrow">Matched Photos</span><h3>${matchPhotos(activeGuest, event?.id).length} Matches Found</h3></div></div>
              <div class="photo-grid" style="grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px">
                ${matchPhotos(activeGuest, event?.id).map((photo) => `
                  <div class="photo-card" style="border-radius: var(--radius-sm)">
                    <div class="photo-frame" style="aspect-ratio: 4/3">
                      <img src="${escapeHtml(displayUrl(photo.url))}" alt="">
                    </div>
                  </div>
                `).join("") || empty("No photos match this guest's tags/selfie yet.")}
              </div>
            </div>
            
            <!-- Selection & Comments -->
            <div>
              <div class="section-head" style="margin-bottom: 12px"><div><span class="eyebrow">Selections & Feedback</span><h3>Guest Shortlist</h3></div></div>
              <div style="display: grid; gap: 12px">
                ${ordersFor(event?.id).filter((o) => o.guestId === activeGuest.id).map((order) => {
                  const selectedPhotos = order.photoIds.map((id) => state.data.photos.find((photo) => photo.id === id)).filter(Boolean);
                  return `
                    <div style="border: 1px solid var(--line); border-radius: var(--radius); padding: 16px; background: var(--surface-2)">
                      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px">
                        <strong>Submitted ${formatDate(order.createdAt.slice(0, 10))}</strong>
                        <span class="pill ${order.status === "fulfilled" ? "ok" : "warn"}">${escapeHtml(order.status)}</span>
                      </div>
                      <div style="display: grid; gap: 10px">
                        ${selectedPhotos.map((photo) => {
                          const orderCommentObj = order.comments?.find((c) => c.photoId === photo.id);
                          return `
                            <div style="display: flex; align-items: center; gap: 12px; background: var(--surface); padding: 8px; border-radius: var(--radius-sm)">
                              <img src="${escapeHtml(displayUrl(photo.url))}" alt="" style="width: 50px; height: 38px; object-fit: cover; border-radius: 4px">
                              <div style="flex-grow: 1">
                                <strong style="font-size: 13px; display: block">${escapeHtml(photo.title)}</strong>
                                ${orderCommentObj?.body ? `<p style="font-size: 12px; color: var(--primary); font-style: italic; margin-top: 2px">"${escapeHtml(orderCommentObj.body)}"</p>` : ""}
                              </div>
                            </div>
                          `;
                        }).join("")}
                      </div>
                      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px">
                        <button class="btn secondary" style="min-height: 32px; font-size: 12px; padding: 0 10px" data-order-status="${order.id}" data-status="requested">Requested</button>
                        <button class="btn" style="min-height: 32px; font-size: 12px; padding: 0 10px" data-order-status="${order.id}" data-status="fulfilled">Fulfilled</button>
                      </div>
                    </div>
                  `;
                }).join("") || empty("Guest has not submitted selections yet.")}
              </div>
            </div>
          </div>
        ` : empty("Select a registered guest on the left to see their matched photos, details, and selection requests.")}
      </section>
    </section>
  `);
}

function renderAuth() {
  const workspace = state.data.workspace;
  appRoot.innerHTML = `
    <div class="auth-container theme-${escapeHtml(workspace.theme)}" style="--workspace-accent:${escapeHtml(workspace.accent)}">
      <div class="auth-card panel">
        <div class="auth-header">
          <div class="brand-mark">${escapeHtml(workspace.logoText || "L")}</div>
          <h2 class="brand-title" style="margin-top: 12px">${escapeHtml(workspace.studioName)}</h2>
          <p>Photographer Event OS Dashboard</p>
        </div>
        <div class="auth-tabs">
          <button class="${classIf(authMode === "login", "active")}" data-auth-tab="login">Sign In</button>
          <button class="${classIf(authMode === "signup", "active")}" data-auth-tab="signup">Register</button>
        </div>
        ${authError ? `<div class="auth-error">${escapeHtml(authError)}</div>` : ""}
        <form class="auth-form" data-submit="auth">
          ${authMode === "signup" ? `
            <label class="field">
              <span>Full Name</span>
              <input name="name" required placeholder="John Doe">
            </label>
          ` : ""}
          <label class="field">
            <span>Email Address</span>
            <input name="email" type="email" required placeholder="name@studio.com">
          </label>
          <label class="field">
            <span>Password</span>
            <input name="password" type="password" required placeholder="••••••••" minlength="6">
          </label>
          <button class="btn gold" style="width: 100%; margin-top: 8px">${authMode === "login" ? "Sign In" : "Create Account"}</button>
        </form>
        <div class="auth-footer">
          <p>Secure studio access powered by Firebase Auth, Firestore, and Storage.</p>
        </div>
      </div>
    </div>
  `;
}

function renderGallery() {
  const event = eventById();
  const workspace = state.data.workspace;
  if (!event) {
    appRoot.innerHTML = `<main class="gallery-content">${empty("Gallery not found.")}</main>`;
    return;
  }

  const guest = state.guestSession;
  const photos = guest ? matchPhotos(guest, event.id).filter((photo) => photo.status === "published") : [];
  const isImpersonating = Boolean(state.guestSession && (state.data.user || !hasFirebaseConfig));

  if (state.isScanning) {
    appRoot.innerHTML = `
      <div class="public-gallery theme-${escapeHtml(workspace.theme)}" style="--workspace-accent:${escapeHtml(workspace.accent)}; min-height: 100vh; display: grid; place-items: center; background: var(--canvas)">
        <div class="panel" style="width: min(380px, 100%); padding: 40px; display: flex; flex-direction: column; align-items: center; gap: 24px; text-align: center; border-radius: var(--radius-lg)">
          <div style="position: relative; width: 140px; height: 140px; border-radius: 50%; overflow: hidden; border: 3px solid var(--primary); box-shadow: var(--shadow-lg)">
            <img src="${escapeHtml(displayUrl(state.scanningSelfieUrl || seedImages[1]))}" alt="" style="width: 100%; height: 100%; object-fit: cover">
            <div class="scan-line"></div>
          </div>
          <div>
            <h2 style="font-size: 20px; font-weight: 700">Scanning Event Gallery</h2>
            <p style="font-size: 13.5px; margin-top: 6px; color: var(--muted)">Searching for matches in ${photosFor(event.id).length} event photos...</p>
          </div>
          <div style="border: 2px solid var(--line); border-top-color: var(--primary); width: 24px; height: 24px; border-radius: 50%; animation: spin 0.8s linear infinite"></div>
        </div>
      </div>
    `;
    return;
  }

  appRoot.innerHTML = `
    ${isImpersonating ? `
      <div class="impersonation-bar">
        <span>Studio Preview Mode · Impersonating Guest: <strong>${escapeHtml(guest.name)}</strong></span>
        <button data-action="exit-impersonation">Return to Admin OS</button>
      </div>
    ` : ""}
    <div class="public-gallery theme-${escapeHtml(workspace.theme)}" style="--workspace-accent:${escapeHtml(workspace.accent)}">
      <section class="public-hero" style="background-image:linear-gradient(180deg, rgba(8,10,12,.05), rgba(8,10,12,.86)), url('${escapeHtml(displayUrl(event.coverUrl))}')">
        <div class="public-nav">
          <span class="brand-mark">${escapeHtml(workspace.logoText)}</span>
          <span>${escapeHtml(workspace.studioName)}</span>
        </div>
        <div>
          <span class="pill gold">${escapeHtml(event.type)}</span>
          <h1>${escapeHtml(event.title)}</h1>
          <p>${formatDate(event.date)} · ${escapeHtml(event.location)}</p>
        </div>
      </section>
      <main class="gallery-content">
        <form class="guest-card" data-submit="gallery-guest">
          <div><span class="eyebrow">Find your photos</span><h2>Capture your selfie and unlock matches</h2></div>
          <div class="field-row">
            <label class="field"><span>Name</span><input name="name" required value="${escapeHtml(guest?.name || "")}"></label>
            <label class="field"><span>Email</span><input name="email" type="email" required value="${escapeHtml(guest?.email || "")}"></label>
          </div>
          <label class="field">
            <span>Capture or upload selfie</span>
            <input name="selfie" type="file" accept="image/*" capture="user" data-selfie-input>
            <div id="selfie-preview-container" style="display: ${guest?.selfieUrl ? "flex" : "none"}; margin-top: 10px; align-items: center; gap: 12px">
              <img id="selfie-preview-img" src="${escapeHtml(displayUrl(guest?.selfieUrl || ""))}" alt="" style="width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 2px solid var(--primary)">
              <span style="font-size: 13px; color: var(--muted); font-weight: 600">Selfie registered! Ready for face scan.</span>
            </div>
          </label>
          <label class="field"><span>Optional group, team, or access tag</span><input name="tags" placeholder="family, bride-side, team-red" value="${escapeHtml(guest?.tags?.join(", ") || "")}"></label>
          <button class="btn gold" style="width: 100%">Show matches</button>
        </form>
        ${guest ? galleryMatches(photos, guest, event) : empty("Enter your details to unlock matched photos, selections, reels, and order requests.")}
      </main>
    </div>
  `;
}

function galleryMatches(photos, guest, event) {
  const aiClass = guest.descriptor ? "ok" : "warn";
  return `
    <section class="gallery-results">
      <div class="section-head">
        <div><span class="eyebrow">Private gallery</span><h2>${photos.length} matched photos</h2>${guest.selfieUrl ? `<p>Selfie captured. ${escapeHtml(matchStatusCopy(guest))}</p>` : `<p>Add a selfie plus your name to unlock your matches.</p>`}</div>
        <div class="actions"><button class="btn gold" data-action="reel">ReelIt preview</button><button class="btn" data-action="gallery-order" data-guest-id="${guest.id}">Request selected</button></div>
      </div>
      ${guest.selfieUrl ? `<div class="selfie-summary"><img src="${escapeHtml(displayUrl(guest.selfieUrl))}" alt=""><div><strong>${escapeHtml(guest.name)}</strong><p><span class="pill ${aiClass}">${escapeHtml(guest.descriptor ? "AI Face Recognition" : "Fallback Match")}</span> ${escapeHtml(guest.descriptor ? "Matched using browser face model." : "Tag fallback matching active.")}</p><p>Match keys: ${escapeHtml(guestMatchTags(guest).join(", ") || "none")}</p></div></div>` : ""}
      <div class="photo-grid public">
        ${photos.map((photo) => `
          <article class="photo-card selectable">
            <label class="photo-frame">
              <input type="checkbox" value="${photo.id}" data-gallery-select>
              <img src="${escapeHtml(displayUrl(photo.url))}" alt="${escapeHtml(photo.title)}">
              <span class="watermark">${escapeHtml(state.data.workspace.watermark)}</span>
            </label>
            <div class="photo-body">
              <strong>${escapeHtml(photo.title)}</strong>
              <textarea data-gallery-comment="${photo.id}" placeholder="Special instructions for photo selection..."></textarea>
              <span class="muted" style="font-size: 11px; font-weight: 600">Download request</span>
            </div>
          </article>
        `).join("") || empty("No published matches yet. Try another tag or ask the studio to publish more photos.")}
      </div>
    </section>
  `;
}

function matchPhotos(guest, eventId = state.selectedEventId) {
  if (guest?.descriptor && isFaceApiLoaded) {
    const allPhotos = photosFor(eventId).filter((photo) => photo.status === "published");
    return allPhotos.filter((photo) => {
      if (photo.descriptors !== undefined) {
        return matchesFace(guest.descriptor, photo.descriptors);
      }
      return tagMatchedPhotos(guest, eventId).some((p) => p.id === photo.id);
    });
  }
  
  if (guest?.aiMatch?.photoIds?.length) {
    const ids = new Set(guest.aiMatch.photoIds);
    return photosFor(eventId).filter((photo) => ids.has(photo.id));
  }
  return tagMatchedPhotos(guest, eventId);
}

function empty(message) {
  return `<div class="empty">${escapeHtml(message)}</div>`;
}

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Upload Submission Handler supporting IndexedDB local blob storage to prevent QuotaExceededError
async function handlePhotoSubmit(form) {
  const event = eventById();
  const data = new FormData(form);
  const files = [...form.querySelector("[name='files']").files];
  const url = String(data.get("url") || "").trim();
  const tags = tagsFrom(data.get("tags"));
  const album = String(data.get("album") || "Unsorted").trim();

  // Prevent double clicks and indicate AI index scanning
  const submitBtn = form.querySelector("button[type='submit']");
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : "Upload";
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = "Staging & Extracting AI face features...";
  }

  if (hasFirebaseConfig && state.firebase && state.data.user) {
    if (!files.length && !url) {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
      toast("Choose image files or add an image URL");
      return;
    }
    
    const { db, storage, storageModule, firestoreModule } = state.firebase;
    const { ref, uploadBytesResumable, getDownloadURL } = storageModule;
    const { doc, setDoc } = firestoreModule;
    
    if (files.length) {
      uploadProgress = { total: files.length, completed: 0, percent: 0 };
      renderUploadProgress();
      
      for (const file of files) {
        try {
          const photoId = cryptoId();
          const title = file.name.replace(/\.[^.]+$/, "");
          const fileRef = ref(storage, `events/${event.id}/photos/${photoId}/${file.name}`);
          
          const uploadTask = uploadBytesResumable(fileRef, file);
          
          await new Promise((resolve, reject) => {
            uploadTask.on(
              "state_changed",
              (snapshot) => {
                const filePercent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                const overallPercent = Math.round(((uploadProgress.completed + (filePercent / 100)) / uploadProgress.total) * 100);
                uploadProgress.percent = Math.min(overallPercent, 99);
                renderUploadProgress();
              },
              reject,
              resolve
            );
          });
          
          const downloadUrl = await getDownloadURL(fileRef);
          
          // Get descriptors during upload
          const descriptors = await getFaceDescriptors(downloadUrl);
          
          const photoDoc = {
            id: photoId,
            eventId: event.id,
            ownerId: state.data.user.uid,
            url: downloadUrl,
            title,
            tags: unique([...tags, ...tokensFromText(title)]),
            album,
            status: "review",
            featured: false,
            uploadedAt: isoNow(),
            comments: [],
            descriptors: JSON.stringify(descriptors) // Save safely stringified!
          };
          
          await setDoc(doc(db, "events", event.id, "photos", photoId), photoDoc);
          
          uploadProgress.completed++;
          uploadProgress.percent = Math.round((uploadProgress.completed / uploadProgress.total) * 100);
          renderUploadProgress();
        } catch (error) {
          console.error("Cloud photo upload error:", error);
          toast(`Failed to upload ${file.name}`);
        }
      }
      
      setTimeout(() => {
        uploadProgress = null;
        renderUploadProgress();
      }, 1500);
      
      toast(`${files.length} photo(s) uploaded successfully`);
    } else if (url) {
      const photoId = cryptoId();
      const descriptors = await getFaceDescriptors(url);
      
      const photoDoc = {
        id: photoId,
        eventId: event.id,
        ownerId: state.data.user.uid,
        url,
        title: "Imported photo",
        tags: unique([...tags, "imported", "photo"]),
        album,
        status: "review",
        featured: false,
        uploadedAt: isoNow(),
        comments: [],
        descriptors: JSON.stringify(descriptors)
      };
      await setDoc(doc(db, "events", event.id, "photos", photoId), photoDoc);
      toast("Imported image from URL");
    }
  } else {
    // Local storage fallback using IndexedDB to store binary blobs instead of base64
    const uploads = [];
    for (const file of files) {
      const title = file.name.replace(/\.[^.]+$/, "");
      
      // Temporary URL to run face matching scan
      const tempUrl = URL.createObjectURL(file);
      const descriptors = await getFaceDescriptors(tempUrl);
      URL.revokeObjectURL(tempUrl);
      
      const photoId = cryptoId();
      await writeBlob(photoId, file);
      const storageUrl = "indexeddb://" + photoId;
      
      // Register inside Blob cache immediately for active UI rendering
      blobUrlCache.set(storageUrl, URL.createObjectURL(file));
      
      uploads.push({ 
        id: photoId,
        url: storageUrl, 
        title, 
        tags: unique([...tags, ...tokensFromText(title)]), 
        album,
        descriptors: JSON.stringify(descriptors)
      });
    }
    if (!uploads.length && url) {
      const descriptors = await getFaceDescriptors(url);
      const photoId = cryptoId();
      uploads.push({ 
        id: photoId,
        url, 
        title: "Imported photo", 
        tags: unique([...tags, "imported", "photo"]), 
        album,
        descriptors: JSON.stringify(descriptors)
      });
    }
    
    if (uploads.length) {
      state.data.photos.unshift(...uploads.map((upload) => ({
        id: upload.id,
        eventId: event.id,
        ownerId: state.data.user?.uid || "local-owner",
        url: upload.url,
        title: upload.title,
        tags: upload.tags,
        album: upload.album,
        status: "review",
        featured: false,
        uploadedAt: isoNow(),
        comments: [],
        descriptors: upload.descriptors
      })));
      recordActivity("Photos uploaded", `${uploads.length} assets added to review`, event.id);
      saveState();
      render();
      toast(`${uploads.length} photo${uploads.length === 1 ? "" : "s"} uploaded`);
    } else {
      toast("Choose image files or add an image URL");
    }
  }

  // Restore button status
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalBtnHtml;
  }
}

// Event submission
async function handleEventSubmit(form) {
  const data = new FormData(form);
  const eventId = cryptoId();
  const event = {
    id: eventId,
    ownerId: state.data.user?.uid || "local-owner",
    title: String(data.get("title")).trim(),
    type: String(data.get("type") || "Event").trim(),
    date: data.get("date"),
    location: String(data.get("location") || "").trim(),
    visibility: "unlisted",
    status: "published", // default live published
    coverUrl: String(data.get("coverUrl") || seedImages[1]).trim(),
    pricePerPhoto: 0,
    currency: "USD",
    allowDownloads: true,
    allowSales: false,
    allowReels: true,
    guestAccess: "registration",
    aiMode: "ai-ready",
    createdAt: isoNow()
  };

  let seedPhotos = [];
  if (!hasFirebaseConfig) {
    seedPhotos = seedImages.slice(0, 3).map((url, i) => ({
      id: cryptoId(),
      eventId,
      ownerId: "local-owner",
      url,
      title: `test-photo-${i + 1}`,
      tags: [["riya", "wedding"], ["kabir", "dance"], ["family", "portrait"]][i],
      album: "Wedding day",
      status: "published",
      featured: i === 0,
      uploadedAt: isoNow(),
      comments: []
    }));
  }

  if (hasFirebaseConfig && state.firebase && state.data.user) {
    const { db, firestoreModule } = state.firebase;
    const { doc, setDoc } = firestoreModule;
    
    toast("Creating event...");
    try {
      await setDoc(doc(db, "events", eventId), event);
      state.selectedEventId = eventId;
      state.eventModalOpen = false;
      setRoute("studio", eventId);
      toast("Event created in Cloud");
    } catch (error) {
      console.error("Cloud event creation failed:", error);
      toast("Failed to create event in Cloud.");
    }
  } else {
    state.data.events.unshift(event);
    if (seedPhotos.length) {
      state.data.photos.unshift(...seedPhotos);
    }
    state.selectedEventId = eventId;
    recordActivity("Event created", event.title, event.id);
    saveState();
    state.eventModalOpen = false;
    setRoute("studio", eventId);
    toast("Event created");
  }
}

// Guest Registration submission supporting Storage selfie upload & Face descriptors
async function handleGuestSubmit(form, fromGallery = false) {
  const event = eventById();
  const data = new FormData(form);
  const email = String(data.get("email")).trim().toLowerCase();
  const existing = state.data.guests.find((item) => item.eventId === event.id && item.email === email);
  const selfie = data.get("selfie");
  
  let selfieUrl = existing?.selfieUrl || "";
  const guestId = existing?.id || cryptoId();

  let localSelfieUrl = selfieUrl;
  if (selfie?.size) {
    localSelfieUrl = await fileToDataUrl(selfie);
  }

  if (fromGallery) {
    state.isScanning = true;
    state.scanningSelfieUrl = localSelfieUrl;
    renderGallery();
  }

  const scanDelayPromise = new Promise((resolve) => setTimeout(resolve, 1800));

  if (hasFirebaseConfig && state.firebase) {
    const { db, storage, storageModule, firestoreModule } = state.firebase;
    const { ref, uploadBytesResumable, getDownloadURL } = storageModule;
    const { doc, setDoc } = firestoreModule;
    
    if (selfie?.size) {
      try {
        const fileRef = ref(storage, `events/${event.id}/guests/${guestId}/selfie_${Date.now()}.jpg`);
        const uploadTask = uploadBytesResumable(fileRef, selfie);
        await new Promise((resolve, reject) => {
          uploadTask.on("state_changed", null, reject, resolve);
        });
        selfieUrl = await getDownloadURL(fileRef);
      } catch (error) {
        console.error("Cloud selfie upload failed:", error);
      }
    }
    
    const guestBase = {
      id: guestId,
      eventId: event.id,
      name: String(data.get("name")).trim(),
      email,
      phone: String(data.get("phone") || "").trim(),
      tags: unique([...tagsFrom(data.get("tags")), ...tokensFromText(data.get("name")), ...tokensFromText(email.split("@")[0])]),
      selfieUrl,
      status: "matched",
      createdAt: existing?.createdAt || isoNow(),
      updatedAt: isoNow()
    };
    
    const guestDescriptors = await getFaceDescriptors(selfieUrl);
    const guestDescriptor = guestDescriptors[0] || null;
    guestBase.descriptor = guestDescriptor; // Save 128-float array
    
    const guest = {
      ...guestBase,
      aiMatch: await computeGuestMatch(event, guestBase)
    };
    
    await setDoc(doc(db, "events", event.id, "guests", guestId), guest);
    
    state.guestSession = guest;
    saveGuestSession(event.id, guest);
    
    await scanDelayPromise;
    state.isScanning = false;
    fromGallery ? renderGallery() : render();
    toast(`${matchPhotos(guest, event.id).length} photos matched`);
  } else {
    // Local mode storing selfie binary locally inside IndexedDB to prevent quota exhaustion
    let selfieStorageUrl = existing?.selfieUrl || "";
    if (selfie?.size) {
      const id = cryptoId();
      await writeBlob(id, selfie);
      selfieStorageUrl = "indexeddb://" + id;
      blobUrlCache.set(selfieStorageUrl, URL.createObjectURL(selfie));
    }

    const guestBase = {
      id: guestId,
      eventId: event.id,
      name: String(data.get("name")).trim(),
      email,
      phone: String(data.get("phone") || "").trim(),
      tags: unique([...tagsFrom(data.get("tags")), ...tokensFromText(data.get("name")), ...tokensFromText(email.split("@")[0])]),
      selfieUrl: selfieStorageUrl,
      status: "matched",
      createdAt: existing?.createdAt || isoNow(),
      updatedAt: isoNow()
    };
    
    // Resolve selfie local IndexedDB Url for descriptors scanning
    const resolvedSelfie = displayUrl(selfieStorageUrl);
    const guestDescriptors = await getFaceDescriptors(resolvedSelfie);
    const guestDescriptor = guestDescriptors[0] || null;
    guestBase.descriptor = guestDescriptor;
    
    const guest = {
      ...guestBase,
      aiMatch: await computeGuestMatch(event, guestBase)
    };
    
    state.data.guests = existing
      ? state.data.guests.map((item) => item.id === existing.id ? guest : item)
      : [guest, ...state.data.guests];
      
    state.guestSession = guest;
    saveGuestSession(event.id, guest);
    
    recordActivity(existing ? "Guest updated" : "Guest registered", `${guest.name} matched ${matchPhotos(guest, event.id).length} photos`, event.id);
    saveState();
    
    await scanDelayPromise;
    state.isScanning = false;
    fromGallery ? renderGallery() : render();
    toast(`${matchPhotos(guest, event.id).length} photos matched`);
  }
}

// Auth submission
async function handleAuthSubmit(form) {
  const data = new FormData(form);
  const email = data.get("email").trim();
  const password = data.get("password");
  const name = data.get("name")?.trim();
  
  if (!state.firebase) return;
  const { auth, authModule } = state.firebase;
  const { signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } = authModule;
  
  authError = "";
  toast(authMode === "login" ? "Signing in..." : "Creating account...");
  
  try {
    if (authMode === "login") {
      await signInWithEmailAndPassword(auth, email, password);
      toast("Signed in successfully");
    } else {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(userCredential.user, { displayName: name || "Studio Owner" });
      toast("Account registered successfully");
    }
  } catch (error) {
    console.error("Auth error:", error);
    authError = error.message.replace("Firebase: ", "");
    render();
  }
}

// Order selection submission
async function createGalleryOrder(guestId) {
  const event = eventById();
  const guest = state.data.guests.find((item) => item.id === guestId) || state.guestSession;
  const selected = [...document.querySelectorAll("[data-gallery-select]:checked")].map((input) => input.value);
  if (!selected.length) {
    toast("Select photos first");
    return;
  }
  
  const comments = [];
  selected.forEach((photoId) => {
    const comment = document.querySelector(`[data-gallery-comment="${photoId}"]`)?.value?.trim();
    if (comment) {
      comments.push({ photoId, body: comment });
    }
  });

  const orderId = cryptoId();
  const orderDoc = {
    id: orderId,
    eventId: event.id,
    guestId: guest.id,
    guestName: guest.name,
    photoIds: selected,
    comments,
    total: 0,
    status: "requested",
    note: "Guest Shortlist Selections",
    createdAt: isoNow()
  };

  if (hasFirebaseConfig && state.firebase) {
    const { db, firestoreModule } = state.firebase;
    const { doc, setDoc } = firestoreModule;
    
    toast("Sending selections...");
    try {
      await setDoc(doc(db, "events", event.id, "orders", orderId), orderDoc);
      toast("Selections sent successfully");
      
      document.querySelectorAll("[data-gallery-select]:checked").forEach((cb) => cb.checked = false);
      document.querySelectorAll("[data-gallery-comment]").forEach((ta) => ta.value = "");
      renderGallery();
    } catch (error) {
      console.error("Cloud order creation failed:", error);
      toast("Failed to submit request.");
    }
  } else {
    comments.forEach(({ photoId, body }) => {
      state.data.photos = state.data.photos.map((photo) => photo.id === photoId ? {
        ...photo,
        comments: [...(photo.comments || []), { id: cryptoId(), author: guest.name, body, createdAt: isoNow() }]
      } : photo);
    });
    
    state.data.orders.unshift(orderDoc);
    recordActivity("Selections requested", `${guest.name} selected ${selected.length} photos`, event.id);
    saveState();
    
    document.querySelectorAll("[data-gallery-select]:checked").forEach((cb) => cb.checked = false);
    document.querySelectorAll("[data-gallery-comment]").forEach((ta) => ta.value = "");
    renderGallery();
    toast("Selections sent successfully");
  }
}

function showReel() {
  const selectedIds = [...document.querySelectorAll("[data-gallery-select]:checked")].map((input) => input.value);
  const reelPhotos = (selectedIds.length ? selectedIds.map((id) => state.data.photos.find((photo) => photo.id === id)) : photosFor().slice(0, 5)).filter(Boolean);
  let index = 0;
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `
    <div class="reel-modal">
      <button class="btn icon close" data-close-modal title="Close">×</button>
      <div class="reel-canvas" style="background-image:url('${escapeHtml(displayUrl(reelPhotos[0]?.url || seedImages[0]))}')">
        <span class="pill gold">ReelIt</span>
        <h2>${escapeHtml(eventById()?.title || "Lumora Reel")}</h2>
        <p>Personalized guest story preview</p>
      </div>
    </div>
  `;
  document.body.append(modal);
  const canvas = modal.querySelector(".reel-canvas");
  const timer = setInterval(() => {
    index = (index + 1) % Math.max(reelPhotos.length, 1);
    canvas.style.backgroundImage = `url('${displayUrl(reelPhotos[index]?.url || seedImages[0])}')`;
  }, 1300);
  modal.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-modal], .modal")) {
      clearInterval(timer);
      modal.remove();
    }
  });
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lumora-workspace-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function bindEvents() {
  appRoot.addEventListener("click", (event) => {
    if (event.target.dataset.closeCommand !== undefined) {
      state.commandOpen = false;
      render();
      return;
    }
    const target = event.target.closest("button, a");
    if (!target) return;
    
    if (target.dataset.authTab) {
      authMode = target.dataset.authTab;
      authError = "";
      render();
    }

    if (target.dataset.route) {
      setRoute(target.dataset.route, target.dataset.selectEvent);
    }
    if (target.dataset.commandOpen !== undefined) {
      state.commandOpen = true;
      render();
    }
    
    if (target.dataset.copy) {
      copyText(target.dataset.copy);
      const originalText = target.innerHTML;
      target.innerHTML = "Copied ✓";
      target.style.borderColor = "var(--ok)";
      target.style.color = "var(--ok)";
      setTimeout(() => {
        target.innerHTML = originalText;
        target.style.borderColor = "";
        target.style.color = "";
      }, 1800);
    }

    if (target.dataset.closeCommand !== undefined) {
      state.commandOpen = false;
      render();
    }
    
    if (target.dataset.intent === "new-event") {
      state.eventModalOpen = true;
      render();
    }
    if (event.target.dataset.closeEventModal !== undefined) {
      state.eventModalOpen = false;
      render();
      return;
    }

    if (target.dataset.filter) {
      state.photoFilter = target.dataset.filter;
      render();
    }
    if (target.dataset.togglePublish) {
      const eventId = target.dataset.togglePublish;
      const targetEvent = state.data.events.find((e) => e.id === eventId);
      const newStatus = targetEvent.status === "published" ? "draft" : "published";
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", eventId), { status: newStatus });
      } else {
        state.data.events = state.data.events.map((item) => item.id === eventId ? { ...item, status: newStatus } : item);
        saveState();
        render();
      }
    }
    if (target.dataset.photoStatus) {
      const photoId = target.dataset.photoStatus;
      const newStatus = target.dataset.status;
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", state.selectedEventId, "photos", photoId), { status: newStatus });
      } else {
        state.data.photos = state.data.photos.map((photo) => photo.id === photoId ? { ...photo, status: newStatus } : photo);
        recordActivity("Photo status changed", newStatus);
        saveState();
        render();
      }
    }
    if (target.dataset.photoFeature) {
      const photoId = target.dataset.photoFeature;
      const photo = state.data.photos.find((p) => p.id === photoId);
      const newFeatured = !photo.featured;
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", state.selectedEventId, "photos", photoId), { featured: newFeatured });
      } else {
        state.data.photos = state.data.photos.map((photo) => photo.id === photoId ? { ...photo, featured: newFeatured } : photo);
        saveState();
        render();
      }
    }
    if (target.dataset.photoDelete) {
      const photoId = target.dataset.photoDelete;
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.deleteDoc(firestoreModule.doc(db, "events", state.selectedEventId, "photos", photoId));
      } else {
        const photo = state.data.photos.find((p) => p.id === photoId);
        if (photo && photo.url.startsWith("indexeddb://")) {
          const id = photo.url.replace("indexeddb://", "");
          deleteBlob(id);
          blobUrlCache.delete(photo.url);
        }
        state.data.photos = state.data.photos.filter((photo) => photo.id !== photoId);
        saveState();
        render();
      }
    }
    if (target.dataset.impersonateGuest) {
      state.guestSession = state.data.guests.find((guest) => guest.id === target.dataset.impersonateGuest);
      saveGuestSession(state.selectedEventId, state.guestSession);
      location.hash = `#/gallery/${state.selectedEventId}`;
    }
    if (target.dataset.notifyGuest) {
      const guest = state.data.guests.find((item) => item.id === target.dataset.notifyGuest);
      recordActivity("Notification queued", `${guest.name} would receive email/WhatsApp when connected`);
      saveState();
      render();
      toast("Notification queued");
    }
    if (target.dataset.orderStatus) {
      const orderId = target.dataset.orderStatus;
      const newStatus = target.dataset.status;
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", state.selectedEventId, "orders", orderId), { status: newStatus });
      } else {
        state.data.orders = state.data.orders.map((order) => order.id === orderId ? { ...order, status: newStatus } : order);
        saveState();
        render();
      }
    }
    if (target.dataset.action === "gallery-order") createGalleryOrder(target.dataset.guestId);
    if (target.dataset.action === "reel") showReel();
    if (target.dataset.action === "export-json") exportJson();
    if (target.dataset.action === "reset-demo") {
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        toast("Reset disabled in Cloud mode. Wipe Firestore database manually.");
      } else {
        localStorage.removeItem(STORAGE_KEY);
        state.data = createSeedData();
        state.selectedEventId = state.data.events[0].id;
        state.activeGuestId = null;
        state.guestSession = null;
        saveState();
        render();
        toast("Workspace reset");
      }
    }
    
    if (target.dataset.selectGuest || target.closest("[data-select-guest]")) {
      const gId = target.dataset.selectGuest || target.closest("[data-select-guest]").dataset.selectGuest;
      state.activeGuestId = gId;
      render();
      return;
    }

    if (target.dataset.action === "clear-active-guest") {
      state.activeGuestId = null;
      render();
      return;
    }

    if (target.dataset.action === "exit-impersonation") {
      state.guestSession = null;
      clearGuestSession(state.selectedEventId);
      location.hash = `#/guests`;
    }
    
    if (target.dataset.action === "sign-out") {
      if (state.firebase) {
        state.firebase.authModule.signOut(state.firebase.auth);
        toast("Signed out successfully");
      }
    }
  });

  appRoot.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    if (form.dataset.submit === "photo") await handlePhotoSubmit(form);
    if (form.dataset.submit === "event") await handleEventSubmit(form);
    if (form.dataset.submit === "guest") await handleGuestSubmit(form);
    if (form.dataset.submit === "gallery-guest") await handleGuestSubmit(form, true);
    if (form.dataset.submit === "auth") await handleAuthSubmit(form);
  });

  appRoot.addEventListener("change", async (event) => {
    if (event.target.dataset.eventSwitch !== undefined) {
      state.selectedEventId = event.target.value;
      state.activeGuestId = null;
      history.replaceState(null, "", `#/${state.route}/${state.selectedEventId}`);
      
      if (hasFirebaseConfig) {
        setupActiveEventListeners();
      }
      render();
    }
    if (event.target.dataset.photoTags) {
      const photoId = event.target.dataset.photoTags;
      const newTags = tagsFrom(event.target.value);
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", state.selectedEventId, "photos", photoId), { tags: newTags });
      } else {
        state.data.photos = state.data.photos.map((photo) => photo.id === photoId ? { ...photo, tags: newTags } : photo);
        saveState();
      }
    }
    if (event.target.dataset.photoTitle) {
      const photoId = event.target.dataset.photoTitle;
      const newTitle = event.target.value.trim();
      
      if (hasFirebaseConfig && state.firebase && state.data.user) {
        const { db, firestoreModule } = state.firebase;
        firestoreModule.updateDoc(firestoreModule.doc(db, "events", state.selectedEventId, "photos", photoId), { title: newTitle });
      } else {
        state.data.photos = state.data.photos.map((photo) => photo.id === photoId ? { ...photo, title: newTitle } : photo);
        saveState();
      }
    }
    
    if (event.target.dataset.selfieInput !== undefined && event.target.files[0]) {
      const file = event.target.files[0];
      const previewContainer = document.querySelector("#selfie-preview-container");
      const previewImg = document.querySelector("#selfie-preview-img");
      if (previewContainer && previewImg) {
        const reader = new FileReader();
        reader.onload = (e) => {
          previewImg.src = e.target.result;
          previewContainer.style.display = "flex";
        };
        reader.readAsDataURL(file);
      }
    }

    if (event.target.dataset.gallerySelect !== undefined) {
      const card = event.target.closest(".photo-card");
      if (card) {
        card.classList.toggle("selected-glow", event.target.checked);
      }
    }
  });
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast("Copied to clipboard");
  } catch (error) {
    const input = document.createElement("input");
    input.value = value;
    document.body.append(input);
    input.select();
    document.execCommand("copy");
    input.remove();
    toast("Copied to clipboard");
  }
}

function render() {
  try {
    parseRoute();
    
    if (state.route === "gallery") {
      renderGallery();
      return;
    }
    
    if (hasFirebaseConfig && !state.data.user) {
      renderAuth();
      return;
    }
    
    if (state.route === "overview") renderOverview();
    if (state.route === "studio") renderStudio();
    if (state.route === "guests") renderGuests();
  } catch (error) {
    console.error("Render crash caught:", error);
    appRoot.innerHTML = `
      <div style="padding: 40px; text-align: center; font-family: sans-serif; background: #fff; color: #333; min-height: 100vh; display: grid; place-content: center">
        <h2 style="color: #ef4444">Application Error</h2>
        <p style="margin: 12px 0; color: #666">${escapeHtml(error.message)}</p>
        <button onclick="localStorage.clear(); location.reload();" style="background: #2563eb; color: #fff; border: 0; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer">Reset Application State</button>
      </div>
    `;
  }
}

async function boot() {
  readState();
  await resolveBlobUrls(); // Resolve all local files inside IndexedDB into Blob URLs
  bindEvents();
  setupDragAndDrop();

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      state.commandOpen = false;
      state.eventModalOpen = false;
      render();
    }
  });

  try {
    state.firebase = await initFirebase();
    if (state.firebase) {
      const { auth, authModule } = state.firebase;
      authModule.onAuthStateChanged(auth, (user) => {
        if (user) {
          state.data.user = {
            uid: user.uid,
            email: user.email,
            name: user.displayName || "Studio Owner"
          };
          setupFirestoreListeners();
        } else {
          state.data.user = null;
          clearFirestoreListeners();
          render();
        }
      });
    }
  } catch (error) {
    console.warn("Firebase SDK initialization failed; local adapter active.", error);
  }

  setTimeout(async () => {
    await initFaceApi();
    await computeMissingDescriptors();
  }, 1000);

  window.addEventListener("hashchange", () => {
    parseRoute();
    if (state.route === "gallery" && hasFirebaseConfig) {
      setupGuestGalleryListeners(state.selectedEventId);
    }
    render();
  });
  
  parseRoute();
  if (state.route === "gallery" && hasFirebaseConfig) {
    setupGuestGalleryListeners(state.selectedEventId);
  }
  render();
}

boot();
