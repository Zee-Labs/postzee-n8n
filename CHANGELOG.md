# Changelog - Postzee n8n Node

## [3.1.0] - 2026-12-01

### Added

- Searchable **From List / By ID** pickers (resource locators) for channels (Post > Create, Channel > Get and Get Next Free Slot), AI avatars (Avatar > Get, Rename, Delete and the avatar option of Image > Generate, searched by name with paging), HeyGen avatars and HeyGen voices (searched by name, language or gender).
- **Avatar Type > Detect Automatically** (new default) in Video > Generate Avatar Video: the node looks up whether the chosen HeyGen avatar is an avatar or a photo avatar.
- **Prompt > Enhance**: the Target Model option lists image or video models, following the "For" choice.
- The credential test explains a rejected key or a missing subscription.
- Node aliases (social media, Instagram, TikTok, AI image, AI video, HeyGen...) so the node is easier to find in the nodes panel.

### Changed

- Shorter action names, which also name new nodes: "Get credits", "Get job status", "Wait for a job", "Estimate avatar cost", "Get the next free slot for a channel", "Get trial reel results of a post". Existing nodes keep their names.
- Node subtitle shows "operation: resource" (for example "create: post").
- Delete operations also return `deleted: true`.
- Channel lists show the platform name ("Acme Store (Instagram (Facebook Business), Acme)") and are sorted by name.

Workflows saved with 3.0.x keep working: channel, avatar and voice IDs saved as plain text are still read.

## [3.0.1] - 2026-12-01

### Changed

- Repository moved to [Zee-Labs/postzee-n8n](https://github.com/Zee-Labs/postzee-n8n).
- Published from GitHub Actions with npm provenance (trusted publishing).
- Package author is Zee Labs LLC (support@postzee.app).

## [3.0.0] - 2026-11-30

Prepared for n8n verification. Workflows built with earlier versions keep working: they stay on node version 1.

### Added

- **Node version 2** with resources and operations: Post, Channel, Customer, Media, Image, Video, Job, Avatar, Account and Prompt.
- **Wait for Completion** on image, video and avatar generation. Checks the status with a growing interval (15 s, 22 s, 34 s, up to 60 s for images; 45 s up to 90 s for videos), honours `Retry-After` on HTTP 429 and returns the last status with `waitTimedOut: true` instead of failing when time runs out.
- **Job > Wait for Completion** to wait for a job started elsewhere.
- Image and video model lists loaded from Postzee, so new models (GPT Image 2.5, Nano Banana 2.1, Seedream 5.5, Seedance 2.5, Kling 4.0, Wan 3.0 and others) appear without an update and retired ones disappear.
- Image generation with an **AI avatar** (consistent character, with angle selection) or an **influencer (LoRA)** identity, reference images, negative prompt, seed, quality, style and raw model parameters.
- Video options: resolution, audio, negative prompt, start and end frames, seed.
- HeyGen avatar and voice pickers loaded from the team's HeyGen account.
- **Avatar** resource: create (optionally waiting until the pictures are ready), estimate cost, get, list with pagination, rename and delete.
- **Post > Get** (publication status and link), **Channel > Get** and **Get Next Free Slot**, **Account > Get Credits**, **Prompt > Enhance**.
- Settings for Reddit, Lemmy, Dribbble, Discord, Slack, Dev.to, Hashnode, WordPress and Listmonk, which the API requires; Telegram, Nostr, VK, WordPress and Listmonk channels.
- TikTok disclosures: own brand, branded content (paid partnership), made with AI, auto music and publish directly or send to inbox.
- YouTube: made for kids, altered or synthetic content and paid placement.
- Clear error messages for invalid key, missing subscription, not enough credits, plan limits, not found, rate limits and server errors.
- Unit tests (Vitest) for request building, error mapping, polling, uploads and both node versions.

### Changed

- New Postzee brand icon (SVG, light and dark themes); the credential has the icon too.
- Scheduled dates without a time zone use the workflow time zone.
- Several images are now separate jobs, one output item each, so each can be followed and fails on its own.
- Uploads are sent as multipart built by the node itself; JPG, PNG, WEBP, GIF, MP4, MOV and WEBM are checked before upload, with the 25 MB and 500 MB limits.
- Build, lint and release with `@n8n/node-cli`; publishing from GitHub Actions with npm provenance.
- Credential test uses the read-only `GET /public/v1/is-connected`.

### Fixed

- Farcaster channels were never listed (the API identifier is `wrapcast`). Version 1 maps the old value.
- Posting to Discord, Slack, Reddit, Lemmy, Dribbble, Dev.to, Hashnode, WordPress and Listmonk always failed validation because their required settings were missing (version 2).
- Batch image jobs stayed "processing" forever in Job Status; version 2 creates one job per image.
- HeyGen emotion was sent but ignored by HeyGen, and the background expected a URL while the API takes a color.
- Errors no longer include stack traces or request bodies in the output.
- Upload no longer depends on the global `FormData`/`Blob`.

### Removed

- `deploy.sh` (local publishing with a token). Releases are published by the GitHub workflow.

## [2.1.0] - 2026-11-29

### Added

- **Instagram Trial Reels** in Create Post (Instagram channels): `Instagram: Trial Reel` (on/off), `Instagram: Trial Mode` (Automatic / Manual) and `Instagram: If the Account Cannot Run a Trial` (Do Not Publish / Publish as a Regular Reel). Sent only for Instagram channels.
- **Get Instagram Trial Reel Results** operation: views, reach, likes, shares, saves, average watch time and skip rate at 1h, 6h, 24h, 48h, 72h and 7 days, plus the share link. Sharing with followers is done in the Instagram app.

## [2.0.0] - 2025-10-20

### 🎯 Major Refactoring: Simplified UX for Create Post

**Breaking Changes:** This version introduces a complete redesign of how posts are created, simplifying the workflow significantly.

### ✨ What Changed

#### Before (v1.x) - Complex and Confusing
