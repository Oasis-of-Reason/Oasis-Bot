import dotenv from 'dotenv';
dotenv.config();
import { writeLog } from './helpers/logger';
import { config } from './config';
import { Client, Collection, GatewayIntentBits, ActivityType, Partials } from 'discord.js';
import path from 'path';
import fs from 'fs';
import { calendarService } from './helpers/googleCalendarService';
import { writeFileSync, unlinkSync } from 'node:fs';
import { prisma } from '@oasis/database';

// Create Discord client
const client = new Client({
	intents: [
		GatewayIntentBits.Guilds,
		GatewayIntentBits.GuildMessages,
		GatewayIntentBits.MessageContent,
		GatewayIntentBits.DirectMessages,
		GatewayIntentBits.GuildVoiceStates,
		GatewayIntentBits.GuildMembers,
	],
	partials: [Partials.Channel, Partials.Message, Partials.GuildMember]
});

// Healthcheck reflects the gateway connection, not merely a running Node PID.
const heartbeatPath = '/tmp/oasis-bot-heartbeat';
const heartbeat = setInterval(() => {
	if (process.platform !== 'win32' && client.isReady()) writeFileSync(heartbeatPath, String(Date.now()));
}, 30_000);
let stopping = false;
async function shutdown() {
	if (stopping) return;
	stopping = true;
	clearInterval(heartbeat);
	if (process.platform !== 'win32') { try { unlinkSync(heartbeatPath); } catch {} }
	client.destroy();
	await prisma.$disconnect();
	process.exit(0);
}
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

// Command collection
(client as any).commands = new Collection();

// Determine if running in dev or production
const isDev = __filename.endsWith('.ts');

// ------------------------
// Load Commands
// ------------------------
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
	const commandFiles = fs.readdirSync(commandsPath).filter(file =>
		file.endsWith(isDev ? '.ts' : '.js')
	);

	for (const file of commandFiles) {
		const command = require(path.join(commandsPath, file));
		const cmd = command.default ?? command; // support TS default exports

		if (cmd?.data?.name) {
			(client as any).commands.set(cmd.data.name, cmd);
			console.log(`Loaded command: ${file}`);
		} else {
			console.warn(`Invalid command module: ${file}`);
		}
	}
} else {
	console.warn('No commands directory found.');
}

// ------------------------
// Load Events
// ------------------------
const eventsPath = path.join(__dirname, 'events');
if (fs.existsSync(eventsPath)) {
	const eventFiles = fs.readdirSync(eventsPath).filter(file =>
		file.endsWith(isDev ? '.ts' : '.js')
	);

	for (const file of eventFiles) {
		const filePath = path.join(eventsPath, file);
		const event = require(filePath);

		if (event?.name && typeof event.execute === 'function') {
			if (event.once) {
				client.once(event.name, (...args: any[]) => event.execute(...args));
			} else {
				client.on(event.name, (...args: any[]) => event.execute(...args));
			}
			console.log(`Loaded event: ${file}`);
		} else {
			console.warn(`Invalid event module: ${file}`);
		}
	}
} else {
	console.warn('No events directory found.');
}

// ------------------------
// Initialize Google Calendar Service
// ------------------------
(async () => {
	if (!process.env.DRAFT_CALENDAR_ID || !process.env.LIVE_CALENDAR_ID) {
		writeLog('Google Calendar sync is disabled: draft/live calendar IDs are not configured.');
		return;
	}
	try {
		await calendarService.init();
		writeLog('✅ Google Calendar service initialized');
		console.log('✅ Google Calendar service initialized');
	} catch (err: any) {
		writeLog(`❌ Failed to initialize Google Calendar service: ${err.message}`);
		console.error('❌ Failed to initialize Google Calendar service:', err);
	}
})();

// ------------------------
// Login and Set Presence
// ------------------------
client.login(config.DISCORD_TOKEN)
	.then(() => {
		client.user?.setPresence({
			activities: [{
				name: 'Oasis planning events',
				type: ActivityType.Streaming,
				url: 'https://vrchat.com/home'
			}],
			status: 'online'
		});
		writeLog('Bot started and presence set.');
		console.log(`Logged in as ${client.user?.tag}!`);
	})
	.catch((error: any) => {
		writeLog(`❌ Error logging in: ${error.message}`);
		console.error('Discord login failed. Check the bot credentials and connection.');
		clearInterval(heartbeat);
		process.exitCode = 1;
	});
