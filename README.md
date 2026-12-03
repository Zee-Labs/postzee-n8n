# n8n-nodes-postzee

This is an n8n community node for [Postzee](https://postzee.app). It lets you publish and schedule social media posts on 25+ networks and generate AI images, videos and avatar videos from your n8n workflows.

Postzee is an AI-powered social media management platform. [n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

- [Installation](#installation)
- [Credentials](#credentials)
- [Operations](#operations)
- [How long-running AI jobs work](#how-long-running-ai-jobs-work)
- [Examples](#examples)
- [Errors](#errors)
- [Compatibility](#compatibility)
- [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

1. In n8n, open **Settings > Community Nodes**.
2. Select **Install**.
3. Enter `n8n-nodes-postzee` and confirm.

The package has no runtime dependencies.

## Credentials

The node authenticates with a Postzee API key.

1. Sign in to [Postzee](https://postzee.app).
2. Open **Settings > API & MCP** and copy your API key. The public API is available on paid plans.
3. In n8n, create a **Postzee API** credential and paste the key.

n8n checks the key when you save the credential. The key is sent in the `Authorization` header to `https://api.postzee.app` only and is never written to node output or error messages.

## Operations

| Resource     | Operations                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Post**     | Create (publish now, schedule or save as draft), Get (publication status and link), Get Many (by date range, team day and customer), Delete, Get Trial Reel Results (Instagram) |
| **Channel**  | Get, Get Many, Get Next Free Slot                                                                                                                                               |
| **Customer** | Get Many                                                                                                                                                                        |
| **Media**    | Upload (JPG, PNG, WEBP, GIF up to 25 MB; MP4, MOV, WEBM up to 500 MB)                                                                                                           |
| **Image**    | Generate (any Postzee image model, 1 to 4 images, reference images, AI avatar or influencer identity)                                                                           |
| **Video**    | Generate (text-to-video and image-to-video models), Generate Avatar Video (HeyGen account connected to your Postzee team)                                                       |
| **Job**      | Get Status, Wait for Completion                                                                                                                                                 |
| **Avatar**   | Create, Estimate Cost, Get, Get Many, Rename, Delete                                                                                                                            |
| **Account**  | Get Credits                                                                                                                                                                     |
| **Prompt**   | Enhance (turn a short idea into a detailed image or video prompt; fails with a clear error when Postzee cannot enhance it)                                                      |

The image and video model lists are loaded from Postzee, so new models appear in the node without an update.

When you add the node from the nodes panel, pick an action (for example **Create a post**, **Generate an image** or **Get credits**): the node is named after it, so a workflow with several Postzee steps reads clearly without renaming them.

Channels, AI avatars, HeyGen avatars and HeyGen voices are chosen with a searchable **From List** picker, or **By ID** (also with an expression). In **Generate Avatar Video**, **Avatar Type** detects automatically whether the HeyGen avatar is an avatar or a photo avatar.

### Create Post

Pick the **Platform**, then the **Channel** (only channels of that platform are listed), the text and the media. Platform-specific fields appear for the chosen platform, for example:

- **Instagram**: post or story, collaborators, Trial Reels. **Facebook Page**: link with preview.
- **YouTube**: title, privacy, tags, made for kids, altered or synthetic content.
- **TikTok**: privacy, comments, duet, stitch, commercial content disclosure (Your Brand, Branded Content or both), made with AI, publish directly or send to the TikTok inbox. The node follows TikTok's content sharing rules, like the Postzee app:
  - **TikTok Privacy** has no preselected value: choose who can watch every post (node version 2.1).
  - Comments, duet and stitch are off unless you turn them on.
  - With **Disclose Commercial Content** on, choose **Your Brand**, **Branded Content** or both. Branded content cannot be private ("Only Me"). The node stops with a clear message before calling the API when one of these rules is not met.
  - The node shows TikTok's Music Usage Confirmation and, for branded content, the Branded Content Policy.
- **Pinterest**: board, title and link. **Reddit**: subreddit, title, kind and flair. **Discord and Slack**: channel ID.
- **Medium, Dev.to, Hashnode, WordPress, Listmonk**: title and the fields each one requires.

Under **Options** you can add a thread or comments, Postzee tags, link shortening, a group ID and extra platform settings as JSON.

Media come from **Media > Upload** or from a finished generation: use the `mediaId` and `mediaUrl` fields of the result. Posts accept media URLs ending in `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.mp4`, `.mov` or `.webm`, in any letter case; a query string after the extension is ignored. The node stops with a clear message before calling the API when a URL has another ending.

### Delete Post

**Post > Delete** removes a scheduled post, a draft or a failed post on every channel it was scheduled to at the same time, so it is not published. A repeating post stops repeating.

Postzee never deletes a post that is already live on a social network. By default, deleting a published post removes it from Postzee only (it stays live on the network) and the result says so (`removedFromCalendarOnly: true`, `publishedChannels`). Turn off **Remove From Calendar Only (Published Posts)** to have it fail with "This post is already live on the social network" instead. A post being published at that moment fails with "This post is being published right now": try again a minute later. Deleting the same post twice is not an error (`status: "already_deleted"`).

## How long-running AI jobs work

Image, video and avatar generation run in the background in Postzee.

- With **Wait for Completion** on (the default), the node waits and returns the finished media. It checks the status with a growing interval (for images: after 15 s, then 22 s, 34 s, up to one check per minute) and respects the `Retry-After` header when the API asks it to slow down. If the job is still running after **Max Wait**, the node returns the last status with `waitTimedOut: true`. The job keeps running and you can pick it up with **Job > Get Status**.
- With it off, the node returns the `jobId` right away.

Generation requests spend credits. The node never repeats them on its own; if you enable n8n's **Retry On Fail** on a generation node, each retry can start a new paid job.

## Examples

### Generate an image and post it to Instagram

1. **Postzee** - Image > Generate: model `Nano Banana 2`, prompt `A cozy coffee shop at sunrise, warm light`, aspect ratio `4:5`, Wait for Completion on.
2. **Postzee** - Post > Create: platform `Instagram (Facebook Business)`, your channel, content `Good morning!`, media ID `{{ $json.mediaId }}`, media URL `{{ $json.mediaUrl }}`.

### Scheduling dates and time zones

Postzee reads a scheduled date in your **team's time zone** (Postzee > Settings → Preferences), not in the time zone of the workflow or of the n8n server:

- `2027-01-15T09:00` (or the date picker) means 09:00 for your team, wherever n8n runs.
- Add an offset for an exact instant: `2027-01-15T09:00-03:00`. `+00:00` means UTC.
- An offset is always kept, even when it is the workflow's own offset (a typed `2027-01-15T09:00-03:00` in a São Paulo workflow is still that exact instant). `Z` is sent as `+00:00`.
- An expression that returns a date (for example `{{ $now.plus({ days: 1 }) }}`) is an exact instant and is sent with its offset, which is the **workflow's** time zone offset. When the workflow and the team are in different zones, `{{ $now.plus({ days: 1 }).set({ hour: 9 }) }}` is 09:00 in the workflow zone, not for the team. For 09:00 team time, send the date without an offset: `{{ $now.plus({ days: 1 }).set({ hour: 9, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm") }}`.
- **Publish Now** and **As Draft** send no date.

Created and listed posts include `scheduledFor`, Postzee's reading of the date (team wall clock, time zone and label). **Get Many** can list the posts of one team day with the **Day** filter (`YYYY-MM-DD`).

### Upload a file from a URL and schedule it on LinkedIn

1. **HTTP Request**: download the image (response format: file).
2. **Postzee** - Media > Upload: input binary field `data`.
3. **Postzee** - Post > Create: platform `LinkedIn`, Publish `At a Date`, media ID `{{ $json.id }}`, media URL `{{ $json.path }}`.

### Check credits before a batch

1. **Postzee** - Account > Get Credits.
2. **If**: continue only when the balance is high enough for the batch.

## Errors

Errors are shown with a clear message and the HTTP status:

| Status | Meaning                                                                                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | A parameter is not valid. Model limits (duration, resolution, aspect ratio) are listed in the message. Not enough credits also returns 400 with the message "Not enough Postzee credits". |
| 401    | The API key is wrong, or the team has no active subscription.                                                                                                                             |
| 402    | A plan limit was reached (for example posts per month).                                                                                                                                   |
| 404    | The ID does not exist or belongs to another team.                                                                                                                                         |
| 429    | Too many requests. Wait and try again; the job poller waits on its own.                                                                                                                   |
| 5xx    | Postzee is temporarily unavailable.                                                                                                                                                       |

With **Continue On Fail** enabled, failed items are returned with an `error` field instead of stopping the workflow.

## Compatibility

- Tested with n8n 2.47. Requires n8n 1.90 or later.
- Node version 2.1 (resources and operations) is the default. Workflows created with earlier versions of this package keep their node version: 0.x to 2.x workflows stay on version 1 and 3.0.x workflows on version 2, unchanged.
- Node version 2.1 adds:
  - **Simplify** (on by default), which returns about 10 useful fields for Post > Get Many, Avatar > Get and Avatar > Get Many. Turn it off for the full answer.
  - TikTok compliance in Post > Create: **TikTok Privacy** is required with no preselected value, and the **Disclose Commercial Content** switch shows **Your Brand** and **Branded Content**.
- Nodes saved with version 2 keep their behaviour: TikTok Privacy keeps its saved value (default "Everyone") and the two brand switches stay as they were. Add the step again from the nodes panel to use the new fields.
- Nodes added with version 0.x of this package (node version 1) keep their names. To get action-based names, add the steps again from the nodes panel.

## Resources

- [Postzee](https://postzee.app)
- [Postzee n8n node documentation](https://docs.postzee.app/integrations/n8n/overview) (also in Portuguese, Spanish, French and German)
- [Postzee API documentation](https://docs.postzee.app)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Support

Open an issue in the [GitHub repository](https://github.com/Zee-Labs/postzee-n8n/issues) or write to support@postzee.app.

## License

[MIT](LICENSE.md)
