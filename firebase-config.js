// Replace these values with your Firebase web app config.
// Keep this project on Firebase Spark plan to avoid paid services.
window.LUMORA_FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Optional production AI face-recognition provider.
// The endpoint must accept POST JSON:
// { event, guest: { selfieUrl, name, email, tags }, photos: [{ id, url, title, tags, album }] }
// And return JSON:
// { photoIds: ["photo-id-1"], confidence: 0.92, message: "Matched by face model" }
window.LUMORA_AI_CONFIG = {
  providerName: "",
  matchEndpoint: "",
  apiKey: ""
};
