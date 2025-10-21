# n8n-nodes-postzee

This is an n8n community node that allows you to use [Postzee](https://postzee.app) in your n8n workflows.

Postzee is a powerful social media scheduling and automation platform that allows you to efficiently manage your social media accounts.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

### Quick Installation

1. Go to **Settings** in your n8n instance
2. Click on **Community Nodes**
3. Click on **Install**
4. Enter `n8n-nodes-postzee` in the npm Package Name field
5. Click **Install**

![Installing Postzee Community Node](https://cdn1.postzee.app/community-node.png)

### Manual Installation (without Docker)

Go to your n8n installation directory (usually `~/.n8n`):

```bash
cd ~/.n8n/custom
npm install n8n-nodes-postzee
```

### Installation with Docker

Create a folder for custom nodes and install the package:

```bash
mkdir -p ~/n8n-custom-nodes
cd ~/n8n-custom-nodes
npm init -y
npm install n8n-nodes-postzee
```

Then mount the folder when running n8n:

```bash
docker run -it --rm \
  --name n8n \
  -p 5678:5678 \
  -e N8N_CUSTOM_EXTENSIONS="~/n8n-custom-nodes" \
  -v ~/.n8n:/home/node/.n8n \
  n8nio/n8n
```

## Operations

The Postzee node supports the following operations:

- **Create Post** - Schedule posts to your social media accounts
- **Delete Post** - Delete a scheduled or published post
- **Get Channels** - Get a list of connected social media channels
- **Get Posts** - Get a list of your scheduled/published posts
- **Upload File** - Upload media files to use in your posts

## Credentials

You need to obtain an API key from your Postzee account:

1. Log in to your [Postzee account](https://dashboard.postzee.app)
2. Go to Settings → API Keys
3. Generate a new API key
4. Copy and paste it into the n8n credential configuration

## Compatibility

- Requires n8n version 0.199.0 or higher
- Node.js 20.15 or higher

## Resources

* [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
* [Postzee API Documentation](https://docs.postzee.app/api)
* [Postzee Website](https://postzee.app)

## Support

For issues or questions:
- Create an issue in this repository
- Contact Postzee support at contato@postzee.app
- Visit our documentation at https://docs.postzee.app

## License

[MIT](LICENSE.md)
