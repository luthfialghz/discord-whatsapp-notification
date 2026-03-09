require('dotenv').config();
const { Client: DiscordClient, GatewayIntentBits } = require('discord.js');
const { Client: WAClient, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

// ── Configuration ────────────────────────────────────────────────────────────
const DISCORD_TOKEN      = process.env.DISCORD_TOKEN;
const DISCORD_CATEGORY_ID = process.env.DISCORD_CATEGORY_ID;
// Format: "6281234567890" (no + sign, no spaces)
// For a group use the group ID from WhatsApp, e.g. "120363xxxxxx@g.us"
const WA_TARGET          = process.env.WHATSAPP_TARGET_NUMBER; // will have @c.us appended for direct chat

// ── WhatsApp Client ───────────────────────────────────────────────────────────
// When running inside Docker, PUPPETEER_EXECUTABLE_PATH points to system Chromium
const puppeteerConfig = {
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
};
if (process.env.PUPPETEER_EXECUTABLE_PATH) {
  puppeteerConfig.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
}

const waClient = new WAClient({
  authStrategy: new LocalAuth({ clientId: 'discord-forwarder' }),
  puppeteer: puppeteerConfig,
});

let waReady = false;

waClient.on('qr', (qr) => {
  console.log('\n[WhatsApp] Scan QR code below with your phone:\n');
  qrcode.generate(qr, { small: true });
});

waClient.on('authenticated', () => {
  console.log('[WhatsApp] Authenticated.');
});

waClient.on('ready', () => {
  console.log('[WhatsApp] Client is ready!');
  waReady = true;
});

waClient.on('disconnected', (reason) => {
  console.warn('[WhatsApp] Disconnected:', reason);
  waReady = false;
});

waClient.initialize();

// ── Discord Client ────────────────────────────────────────────────────────────
// ⚠️  MessageContent is a Privileged Intent.
//     You MUST enable it in the Discord Developer Portal:
//     Applications → Your Bot → Bot → Privileged Gateway Intents → MESSAGE CONTENT INTENT
const discordClient = new DiscordClient({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // requires privileged intent toggle in dev portal
  ],
});

discordClient.once('ready', () => {
  console.log(`[Discord] Logged in as ${discordClient.user.tag}`);
  console.log(`[Discord] Monitoring category ID: ${DISCORD_CATEGORY_ID}`);
});

discordClient.on('messageCreate', async (message) => {
  // Ignore bots (including ourselves)
  if (message.author.bot) return;

  // Only forward messages from the target category
  const channel = message.channel;
  if (!channel.parentId || channel.parentId !== DISCORD_CATEGORY_ID) return;

  if (!waReady) {
    console.warn('[WhatsApp] Client not ready yet, skipping message from', channel.name);
    return;
  }

  // ── Build message info ───────────────────────────────────────────────────
  const serverName  = message.guild ? message.guild.name : 'Unknown Server';
  const channelName = channel.name || 'Unknown Channel';
  const authorName  = message.author.username;
  const content     = message.content || '';

  // Collect attachments
  const attachmentList = [...message.attachments.values()];
  const attachmentUrls = attachmentList.map((a) => `📎 ${a.name}\n${a.url}`).join('\n');

  // Collect embeds
  const embedLines = message.embeds
    .map((e) => [e.title && `*${e.title}*`, e.description, e.url].filter(Boolean).join('\n'))
    .join('\n');

  // Timestamp (WIB = UTC+7)
  const now = new Date();
  const timeStr = now.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // ── Format aesthetic WhatsApp message ────────────────────────────────────
  const DIVIDER = '─────────────────────';
  let lines = [];
  lines.push('🔔 *Pesan Baru dari Discord*');
  lines.push(DIVIDER);
  lines.push(`🏠 *Server* : ${serverName}`);
  lines.push(`📢 *Channel* : #${channelName}`);
  lines.push(`👤 *Dari*  : @${authorName}`);
  lines.push(DIVIDER);
  if (content) {
    lines.push(`💬 ${content}`);
  }
  if (embedLines) {
    lines.push(embedLines);
  }
  if (attachmentUrls) {
    lines.push(attachmentUrls);
  }
  lines.push(DIVIDER);
  lines.push(`🕐 _${timeStr} WIB_`);

  const text = lines.join('\n');

  // Determine the chat ID — individuals need @c.us suffix
  const chatId = WA_TARGET.includes('@') ? WA_TARGET : `${WA_TARGET}@c.us`;

  try {
    await waClient.sendMessage(chatId, text);
    console.log(`[Forwarded] #${channelName} → ${chatId}`);
  } catch (err) {
    console.error('[Error] Failed to send WhatsApp message:', err.message);
  }
});

// ── Start Discord ─────────────────────────────────────────────────────────────
discordClient.login(DISCORD_TOKEN).catch((err) => {
  console.error('[Discord] Login failed:', err.message);
  process.exit(1);
});
