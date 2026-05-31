// ============================================================
// YouTube Live Notification Discord Bot
// ============================================================
// Required: npm install discord.js axios dotenv
// ============================================================

require("dotenv").config();
const { Client, GatewayIntentBits, EmbedBuilder } = require("discord.js");
const axios = require("axios");

// ─── CONFIG ──────────────────────────────────────────────────
const DISCORD_TOKEN       = process.env.DISCORD_TOKEN;       // Your Discord bot token
const NOTIFICATION_CHANNEL_ID = process.env.CHANNEL_ID;     // Channel to send notifications
const YOUTUBE_CHANNEL_ID  = process.env.YOUTUBE_CHANNEL_ID; // Your YouTube channel ID (UCxxxxxxxx)
const YOUTUBE_API_KEY     = process.env.YOUTUBE_API_KEY;    // YouTube Data API v3 key
const CHECK_INTERVAL_MS   = 2 * 60 * 1000;                  // Check every 2 minutes

// ─── STATE ───────────────────────────────────────────────────
let lastLiveVideoId = null;
let notificationMessageId = null;

// ─── DISCORD CLIENT ──────────────────────────────────────────
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

// ─── YOUTUBE LIVE CHECK ──────────────────────────────────────
async function checkYouTubeLive() {
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${YOUTUBE_CHANNEL_ID}&eventType=live&type=video&key=${YOUTUBE_API_KEY}`;
    const res = await axios.get(url);
    const items = res.data.items;

    if (items && items.length > 0) {
      const liveItem = items[0];
      const videoId = liveItem.id.videoId;

      // Don't re-notify if already sent for this stream
      if (videoId === lastLiveVideoId) return;

      lastLiveVideoId = videoId;

      const snippet = liveItem.snippet;
      const title       = snippet.title;
      const channelName = snippet.channelTitle;
      const thumbnail   = snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url;
      const streamUrl   = `https://youtu.be/${videoId}`;

      await sendLiveNotification({ title, channelName, thumbnail, streamUrl, videoId });
    } else {
      // Stream ended — reset so next live triggers a new notification
      if (lastLiveVideoId !== null) {
        console.log("Stream ended. Resetting live state.");
        lastLiveVideoId = null;
        notificationMessageId = null;
      }
    }
  } catch (err) {
    console.error("Error checking YouTube live status:", err.message);
  }
}

// ─── SEND DISCORD NOTIFICATION ───────────────────────────────
async function sendLiveNotification({ title, channelName, thumbnail, streamUrl, videoId }) {
  try {
    const channel = await client.channels.fetch(NOTIFICATION_CHANNEL_ID);
    if (!channel) return console.error("Channel not found!");

    // --- Embed (mimics the rich preview in the screenshot) ---
    const embed = new EmbedBuilder()
      .setColor(0xFF0000)                          // YouTube red
      .setAuthor({
        name: channelName,
        iconURL: "https://www.youtube.com/favicon.ico",
        url: `https://www.youtube.com/channel/${YOUTUBE_CHANNEL_ID}`,
      })
      .setTitle(`🔴 ${title}`)
      .setURL(streamUrl)
      .setDescription(`**${channelName}** is live on YouTube!\n\n▶️ [Watch Stream](${streamUrl})`)
      .setImage(thumbnail)
      .addFields(
        { name: "📺 Platform", value: "YouTube", inline: true },
        { name: "🎮 Status",   value: "🔴 LIVE",  inline: true },
      )
      .setFooter({ text: "YouTube Live" })
      .setTimestamp();

    // --- Send @everyone ping + embed ---
    const message = await channel.send({
      content: `@everyone **${channelName}** is live! 🔴`,
      embeds: [embed],
    });

    notificationMessageId = message.id;
    console.log(`✅ Live notification sent for video: ${videoId}`);
  } catch (err) {
    console.error("Error sending Discord notification:", err.message);
  }
}

// ─── BOT READY ───────────────────────────────────────────────
client.once("ready", () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
  console.log(`📡 Monitoring YouTube channel: ${YOUTUBE_CHANNEL_ID}`);
  console.log(`🔔 Notifications → channel ID: ${NOTIFICATION_CHANNEL_ID}`);

  // Start polling immediately, then every CHECK_INTERVAL_MS
  checkYouTubeLive();
  setInterval(checkYouTubeLive, CHECK_INTERVAL_MS);
});

// ─── LOGIN ───────────────────────────────────────────────────
client.login(DISCORD_TOKEN);
