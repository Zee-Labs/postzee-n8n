# Changelog - Postzee n8n Node

## [3.2.0] - Unreleased

Needs the Postzee API update that reads dates in the team's time zone (optional date for "now" and drafts, `scheduledFor`, `day=`) and the post delete update (`removeFromCalendarOnly`). Publish it only after both are live.

### Changed

- **Post > Create** sends the scheduled date in your **team's time zone** (Postzee > Settings → Preferences): the date you pick, or type as `2027-01-15T09:00`, is sent as is, with no conversion to the workflow time zone. Before 3.2.0 the node converted it from the workflow time zone to UTC, so a workflow in another zone than the team scheduled at a different hour.
  - A date with an offset (`2027-01-15T09:00-03:00`) is an exact instant and is sent unchanged, even when the offset is the workflow's own. `+00:00` means UTC.
  - A date ending in `Z` (for example from `toISOString()`) is sent as `+00:00`, so it keeps meaning UTC.
  - A date returned by an expression as a date object (`{{ $now.plus({ days: 1 }) }}`) is sent with its offset (the workflow time zone's). For the team's local time from an expression, format it without an offset: `{{ $now.plus({ days: 1 }).set({ hour: 9, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm") }}`.
  - A date without a time (`2027-01-15`) is refused before calling the API.
  - Version 1 nodes follow the same rules.
- **Publish Now** and **As Draft** no longer send a date (version 1 too).
- **Channel > Get Next Free Slot** returns `date` as the exact UTC moment (`2026-12-16T10:00:00.000Z`) instead of a UTC time without an offset, so mapping it into **Post > Create** keeps the same moment. The new `local` field is the slot in your team's time zone.
- Every request names the node and its version (`x-postzee-client: n8n-nodes-postzee/3.2.0`), so Postzee reads the dates of older versions as before.
- Help text of the Date field (versions 1 and 2) explains the team time zone.
- **Post > Delete** deletes the post on every channel it was scheduled to at the same time (as in the Postzee calendar) and returns which channels and time were removed. A post being published at that moment answers "This post is being published right now", and deleting it again answers `status: "already_deleted"` instead of an error.

### Added

- **Post > Delete**: **Remove From Calendar Only (Published Posts)** option, on by default (same as before: a published post leaves the Postzee calendar and stays live on the network; the result now says so with `removedFromCalendarOnly: true` and `publishedChannels`). Turn it off to have deleting a published post fail with "This post is already live on the social network" instead.
- **Post > Get Many**: **Day** filter (`YYYY-MM-DD`, a day in your team's time zone). Start Date and End Date are not needed when it is set.
- Created and listed posts include `scheduledFor` from Postzee (team wall clock, time zone, offset, UTC, weekday and label), also with **Simplify** on.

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
- Node version **2.1** (new default) adds **Simplify** to Post > Get Many, Avatar > Get and Avatar > Get Many (on by default; about 10 flat fields such as `channelName`, `platform` and `imageUrls`). Nodes saved with version 2 keep returning the full answer.
- Post > Create checks the media URLs before calling the API: posts accept files ending in .png, .jpg, .jpeg, .gif, .webp, .mp4, .mov or .webm, in any letter case, with any query string ignored (the same rule as the Postzee API). Attaching WEBP, MOV and WEBM files needs the Postzee API update of 2026-12-01; until it is live, the API refuses them.
- Node version **2.1**, TikTok compliance in Post > Create, following TikTok's content sharing rules and the Postzee app:
  - **TikTok Privacy** is required and has no preselected value: the creator chooses the audience of every post.
  - **Disclose Commercial Content** switch; when on, **Your Brand**, **Branded Content** or both must be chosen. The brand switches are sent only when disclosure is on.
  - Branded content cannot be private ("Only Me").
  - Notices with TikTok's Music Usage Confirmation and, for branded content, Branded Content Policy.
  - The node checks these rules before calling the API. Comments, duet and stitch stay off unless turned on.
  - Nodes saved with version 2 are unchanged: TikTok Privacy keeps its default ("Everyone") and the two brand switches work as before.
- **Facebook Link URL** in Post > Create (Facebook Page).
- Channel > Get Many: the Platform filter is a list of platforms.
- Placeholders follow the n8n style ("e.g. ...").
- The credential and node documentation links point to the n8n pages of docs.postzee.app; the API key is under Settings > API & MCP.
- Waiting for a job stops within 5 seconds when the execution is cancelled.

### Fixed

- **Prompt > Enhance** fails with "Postzee could not enhance the prompt" when the API answers `success: false`, instead of returning the original prompt as if it had been enhanced. With **Continue On Fail**, the item gets an `error` field.
- Version 1: the Facebook link URL of Create Post was no longer sent since 3.0.0. Workflows built with 2.x post the link again.
- Avatar Type > Detect Automatically falls back to "Avatar" when the HeyGen avatar list cannot be read, instead of stopping the generation.

Workflows saved with 3.0.x keep working: channel, avatar and voice IDs saved as plain text are still read. A test replays 2.x parameter sets (recorded from the 2.1.0 node) against node version 1.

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
