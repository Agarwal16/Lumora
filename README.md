# Lumora

Lumora is a high-end event media gallery and proofing app for photographers, studios, and event teams. It is designed around the same category workflows as modern AI gallery platforms: event publishing, guest registration, photo matching, branded galleries, selections, comments, reels, and order requests.

The current build is a production-style local-first implementation. All core workflows run end-to-end in the browser using durable local storage, while the project remains Firebase Hosting compatible.

## Product workflows

- Create and publish events with gallery links.
- Upload images from files or URLs into a review queue.
- Tag, curate, feature, publish, and watermark gallery assets.
- Register guests from the studio or public gallery.
- Match guest galleries using a configured AI face-recognition endpoint, with name/tag/filename fallback when AI is not configured.
- Let guests select photos, leave comments, preview reels, and submit order requests.
- Manage orders and fulfillment status from the studio dashboard.
- Configure studio branding, gallery theme, watermark, contact details, and export/import workspace JSON.

## Free-only architecture

- Firebase Hosting for the static app.
- Firebase Auth with email/password only.
- Firestore for event, guest, selection, comment, and order-request metadata.
- Firebase Storage for event photos and guest selfies.
- No Cloud Functions, Cloud Run, paid SMS, paid AI APIs, Stripe, Razorpay, or App Hosting.

Because server-side AI and payment processing need paid infrastructure or external paid services, this version uses free-plan alternatives unless you configure providers:

- Face search calls `window.LUMORA_AI_CONFIG.matchEndpoint` when configured. Without that endpoint, Lumora uses guest names, tags, groups, photo filenames, titles, and albums for deterministic matching.
- Photo selling is implemented as order requests. The photographer can handle payment offline and mark orders fulfilled.
- Reels are browser previews generated from matched/selected photos.

For true production AI face recognition, WhatsApp delivery, payment capture, and large camera-to-cloud ingest, Lumora needs server-side services beyond the Firebase Spark-only static build.

## AI face matching contract

Configure `firebase-config.js`:

```js
window.LUMORA_AI_CONFIG = {
  providerName: "Your AI Provider",
  matchEndpoint: "https://your-api.example.com/match-faces",
  apiKey: "optional-token"
};
```

Lumora sends:

```json
{
  "event": { "id": "event-id", "title": "Event name" },
  "guest": {
    "id": "guest-id",
    "name": "Guest Name",
    "email": "guest@example.com",
    "tags": ["guest", "family"],
    "selfieUrl": "data:image/jpeg;base64,..."
  },
  "photos": [
    { "id": "photo-id", "url": "https://...", "title": "riya-family-001", "tags": ["riya"], "album": "Wedding day" }
  ]
}
```

The endpoint must return:

```json
{
  "photoIds": ["photo-id"],
  "confidence": 0.92,
  "message": "Matched by face model"
}
```

If the endpoint is missing or fails, Lumora falls back to deterministic matching from names, filenames, albums, and tags.

## Setup

1. Create a Firebase project on the Spark plan.
2. Enable Authentication > Email/Password.
3. Create a Firestore database.
4. Create Firebase Storage.
5. Copy your Firebase web app config into `firebase-config.js`.
6. Deploy rules:

```bash
firebase deploy --only firestore:rules,storage
```

7. Deploy hosting:

```bash
firebase deploy --only hosting
```

## Local use

Run a local static server from this folder:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000/
```

Without Firebase config, Lumora runs in local production-preview mode using browser storage.

## Spark plan limits to watch

Keep images compressed and event galleries small. Firebase currently documents Spark no-cost limits for Authentication, Firestore, Storage, and Hosting, but limits can change, so check the official Firebase pricing page before production use.
