/**
 * TeamSpeak to Discord Bridge - Main Entry Point
 * Initializes and runs the bridge application
 */

import { loadConfig, getConfig } from '../shared/config/index.js';
import { createLogger } from '../shared/utils/logger.js';
import { BridgeError, ConfigurationError, isOperationalError } from '../shared/utils/errors.js';
import { createTS3Client, createTS5Client, createDiscordClient, registerBuiltinCommands, TS3QueryClient, DiscordClient } from '../index.js';
import { bridgeCore } from '../bridge/index.js';
import { tsEventEmitter } from '../teamspeak/events/index.js';
import type { TS3ClientConnectEvent, TS3ClientDisconnectEvent, TS3ClientMoveEvent, TS3ClientTalkEvent, TS3TextMessageEvent } from '../teamspeak/types.js';

// Type helper for EventEmitter listeners that return void
type EventListener<T> = (event: T) => void;

// Helper to make event listeners compatible with EventEmitter's void return type
function asListener<T>(fn: (event: T) => void): (event: T) => void {
  return ((event: T) => { fn(event); }) as (event: T) => void;
}

function asListener2<T1, T2>(fn: (event1: T1, event2: T2) => void): (event1: T1, event2: T2) => void {
  return ((event1: T1, event2: T2) => { fn(event1, event2); }) as (event1: T1, event2: T2) => void;
}

function asListener3<T1, T2, T3>(fn: (event1: T1, event2: T2, event3: T3) => void): (event1: T1, event2: T2, event3: T3) => void {
  return ((event1: T1, event2: T2, event3: T3) => { fn(event1, event2, event3); }) as (event1: T1, event2: T2, event3: T3) => void;
}

// Initialize logger early
const logger = createLogger('bot:main');

// Global bridge instance for commands
declare global {
  var bridgeInstance: {
    teamspeak: TS3QueryClient;
    discord: DiscordClient;
    bridgeCore: InstanceType<typeof import('../bridge/index.js').BridgeCore>;
  };
}

async function main(): Promise<void> {
  let tsClient: TS3QueryClient | null = null;
  let dcClient: DiscordClient | null = null;

  try {
    // Load and validate configuration first
    const config = loadConfig();

    logger.info({
      environment: config.environment,
      discordGuild: config.discord.guildId,
      teamspeakHost: config.teamspeak.host,
    }, 'Starting TeamSpeak to Discord Bridge...');

    logger.info({}, 'Configuration loaded');

    // Log startup info
    logger.info({
      version: process.env['npm_package_version'] || '0.1.0',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    }, 'Bridge starting');

    // =======================================================================
    // Initialize TeamSpeak Client
    // =======================================================================
    logger.info({}, 'Initializing TeamSpeak client...');
    tsClient = createTS3Client({
      host: config.teamspeak.host,
      port: config.teamspeak.port,
      username: config.teamspeak.username,
      password: config.teamspeak.password,
      serverId: Number(config.teamspeak.serverId),
      nickname: config.teamspeak.nickname,
      reconnectInterval: config.teamspeak.reconnectInterval,
      maxReconnectAttempts: config.teamspeak.maxReconnectAttempts,
    });

    // Forward TS events to bridge core
    // @ts-expect-error - EventEmitter listener return type mismatch (void vs never)
    tsEventEmitter.on('client:connect', (event: TS3ClientConnectEvent) => { bridgeCore.emit('ts:client:connect', event); });
    // @ts-expect-error - EventEmitter listener return type mismatch (void vs never)
    tsEventEmitter.on('client:disconnect', (event: TS3ClientDisconnectEvent) => { bridgeCore.emit('ts:client:disconnect', event); });
    // @ts-expect-error - EventEmitter listener return type mismatch (void vs never)
    tsEventEmitter.on('client:move', (event: TS3ClientMoveEvent) => { bridgeCore.emit('ts:client:move', event); });
    // @ts-expect-error - EventEmitter listener return type mismatch (void vs never)
    tsEventEmitter.on('client:talk', (event: TS3ClientTalkEvent) => { bridgeCore.emit('ts:client:talk', event); });
    // @ts-expect-error - EventEmitter listener return type mismatch (void vs never)
    tsEventEmitter.on('chat:message', (event: TS3TextMessageEvent) => { bridgeCore.emit('ts:chat:message', event); });

    await tsClient.connect();
    logger.info({}, 'TeamSpeak client connected');

    // =======================================================================
    // Initialize Discord Client
    // =======================================================================
    logger.info('Initializing Discord client...');
    dcClient = createDiscordClient({
      token: config.discord.token,
      clientId: config.discord.clientId,
      guildId: config.discord.guildId,
      intents: config.discord.intents,
    });

    // Register built-in commands
    registerBuiltinCommands(dcClient as any);

    // Forward Discord events to bridge core
    dcClient.on('messageCreate', asListener((message: any) => { bridgeCore.emit('discord:messageCreate', message); }));
    dcClient.on('messageUpdate', asListener2((oldMsg: any, newMsg: any) => { bridgeCore.emit('discord:messageUpdate', oldMsg, newMsg); }));
    dcClient.on('messageDelete', asListener((message: any) => { bridgeCore.emit('discord:messageDelete', message); }));
    dcClient.on('voiceStateUpdate', asListener2((oldState: any, newState: any) => { bridgeCore.emit('discord:voiceStateUpdate', oldState, newState); }));
    dcClient.on('reactionAdd', asListener2((reaction: any, user: any) => { bridgeCore.emit('discord:reactionAdd', reaction, user); }));
    dcClient.on('reactionRemove', asListener2((reaction: any, user: any) => { bridgeCore.emit('discord:reactionRemove', reaction, user); }));
    dcClient.on('threadCreate', asListener((thread: any) => { bridgeCore.emit('discord:threadCreate', thread); }));
    dcClient.on('threadUpdate', asListener2((oldThread: any, newThread: any) => { bridgeCore.emit('discord:threadUpdate', oldThread, newThread); }));
    dcClient.on('threadDelete', asListener((thread: any) => { bridgeCore.emit('discord:threadDelete', thread); }));
    dcClient.on('guildMemberAdd', asListener((member: any) => { bridgeCore.emit('discord:guildMemberAdd', member); }));
    dcClient.on('guildMemberRemove', asListener((member: any) => { bridgeCore.emit('discord:guildMemberRemove', member); }));
    dcClient.on('guildMemberUpdate', asListener2((oldMember: any, newMember: any) => { bridgeCore.emit('discord:guildMemberUpdate', oldMember, newMember); }));

    // Make bridge instance globally available for commands
    global.bridgeInstance = {
      teamspeak: tsClient,
      discord: dcClient,
      bridgeCore: bridgeCore,
    };

    await dcClient.connect();
    logger.info({
      version: process.env['npm_package_version'] || '0.1.0',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    }, 'Discord client connected');

    // =======================================================================
    // Initialize Bridge Core
    // =======================================================================
    logger.info({}, 'Initializing Bridge Core...');
    await bridgeCore.start();

    // =======================================================================
    // Log startup info
    // =======================================================================
    logger.info('Bridge starting');

    logger.info('Bridge initialization complete');
    logger.info('Bridge is running. Press Ctrl+C to stop.');

    // =======================================================================
    // Graceful Shutdown
    // =======================================================================
    const shutdown = async (signal: string): Promise<void> => {
      logger.info({ signal }, `Received ${signal}, shutting down gracefully...`);

      try {
        if (bridgeCore) {
          await bridgeCore.stop();
        }
        if (dcClient) {
          await dcClient.disconnect();
        }
        if (tsClient) {
          await tsClient.disconnect();
        }
      } catch (error) {
        logger.error({ error }, 'Error during shutdown');
      }

      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    // Keep process alive
    await new Promise(() => {});
  } catch (error) {
    if (error instanceof BridgeError) {
      logger.error({ ...error.context, err: error }, error.message);
      if (!isOperationalError(error)) {
        logger.fatal('Non-operational error, exiting');
        process.exit(1);
      }
    } else {
      logger.fatal({ error: String(error) }, 'Unexpected error during startup');
    }

    // Cleanup on error
    try {
      if (dcClient) await dcClient.disconnect();
      if (tsClient) await tsClient.disconnect();
    } catch {}

    process.exit(1);
  }
}

// Run the application
main();