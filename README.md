# Discord → WhatsApp Forwarder

Forwards new messages from a **specific Discord category** to a **WhatsApp chat** (personal or group).

## Stack
- [`discord.js`](https://discord.js.org/) — listens for Discord messages  
- [`whatsapp-web.js`](https://docs.wwebjs.dev/) — sends WhatsApp messages via Puppeteer  

---

## Setup

### 1. Discord Bot
1. Go to https://discord.com/developers/applications and create a new application.
2. Under **Bot**, create a bot and copy the **Token**.
3. Enable **Message Content Intent** under *Privileged Gateway Intents*.
4. Invite the bot to your server with `bot` scope + `Read Messages/View Channels` & `Read Message History` permissions.

### 2. Get the Category ID
1. Enable **Developer Mode** in Discord (*Settings → Advanced → Developer Mode*).
2. Right-click the **category** you want to monitor → **Copy Category ID**.

### 3. Configure `.env`
Edit the `.env` file in the project root:

```env
DISCORD_TOKEN=your_discord_bot_token_here
DISCORD_CATEGORY_ID=your_discord_category_id_here

# Personal chat: country code + number (no + sign)
WHATSAPP_TARGET_NUMBER=6281234567890

# Group chat: use the group ID ending in @g.us
# WHATSAPP_TARGET_NUMBER=120363xxxxxx@g.us
```

### 4. Install Dependencies
```bash
npm install
```

### 5. Run
```bash
node index.js
```

On first run, a **QR code** will appear in the terminal. Scan it with the WhatsApp app linked to the number you want to send messages *from* (*Linked Devices → Link a device*).

Session data is saved locally in `.wwebjs_auth/` so you won't need to re-scan on restarts.

---

## How It Works
1. The script connects to both Discord (via bot) and WhatsApp (via QR / saved session).
2. Every new message in **any channel under the target category** is intercepted.
3. The message (text, attachment URLs, embed info) is formatted and sent to the configured WhatsApp chat.

## Notes
- Messages from bots (including this bot) are ignored.
- The WhatsApp account used must have the target number/group in its contacts.
- For groups, get the group's internal ID by messaging the bot from within the group and logging `message.from`.
