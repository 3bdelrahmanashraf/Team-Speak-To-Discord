/**
 * Core Bridge Module - Main bridge orchestration
 * Coordinates TeamSpeak and Discord connections
 */

import { EventEmitter } from 'node:events';
import { getConfig } from '../shared/config/index.js';
import { createLogger } from '../shared/utils/logger.js';
import type { BridgeState, BridgeEvents, TSClient, TSChannel, DiscordVoiceState, UserLink, ChannelMapping, DiscordMessage, AudioConfig, RoleMapping } from '../shared/types/index.js';
import { BridgeError, ConnectionError, TeamSpeakError, DiscordError } from '../shared/utils/errors.js';
import { ChatSync } from './chat/index.js';
import { createTS3QueryClient, TS3QueryClient } from '../teamspeak/ts3/client.js';
import { createDiscordClient, DiscordClient } from '../discord/client.js';
import { AudioPipeline, createAudioPipeline, type AudioPipelineConfig } from './audio/index.js';
import { UserManager, createUserManager } from './user/index.js';

const logger = createLogger('bridge:core');

export interface CommandContext {
  platform: 'teamspeak' | 'discord';
  userId: string;
  username: string;
  channelId?: string;
}

export class BridgeCore extends EventEmitter {
  private state: BridgeState = 'disconnected';
  private config = getConfig();
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts: number;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private healthCheckTimer: ReturnType<typeof setTimeout> | null = null;

  // Component references (to be initialized)
  private teamspeakClient: TS3QueryClient | null = null;
  private discordClient: DiscordClient | null = null;
  private audioPipeline: AudioPipeline | null = null;
  private chatSync: ChatSync | null = null;
  private userManager: UserManager | null = null;

  // State tracking
  private connectedTSClients: Map<string, TSClient> = new Map();
  private connectedDiscordUsers: Map<string, DiscordVoiceState> = new Map();
  private userLinks: Map<string, UserLink> = new Map();
  private channelMappings: Map<string, ChannelMapping> = new Map();

  // Rich Presence tracking
  private tsConnectedUsers: number = 0;
  private dcConnectedUsers: number = 0;
  private tsChannelsActive: number = 0;
  private tsConnected: boolean = false;
  private dcConnected: boolean = false;

  constructor() {
    super();
    this.maxReconnectAttempts = this.config.bridge.maxConcurrentUsers; // Using maxConcurrentUsers as fallback

    // Initialize chat sync
    this.chatSync = new ChatSync(this.config.chat);

    // Connect chat sync events
    this.chatSync.on('ts:message', this.handleTSChatMessageFromSync.bind(this));
    this.chatSync.on('dc:message', this.handleDiscordMessageFromSync.bind(this));
    this.chatSync.on('send:discord', this.handleSendToDiscord.bind(this));
    this.chatSync.on('send:teamspeak', this.handleSendToTeamSpeak.bind(this));
    this.chatSync.on('edit:discord', this.handleDiscordEdit.bind(this));
    this.chatSync.on('delete:discord', this.handleDiscordDelete.bind(this));
    this.chatSync.on('edit:teamspeak', this.handleTSEdit.bind(this));
    this.chatSync.on('delete:teamspeak', this.handleTSDelete.bind(this));

    // Thread events
    this.on('thread:mapping:create', this.handleThreadMappingCreate.bind(this));
    this.on('thread:mapping:remove', this.handleThreadMappingRemove.bind(this));
    this.on('thread:sync', this.handleThreadSync.bind(this));
    this.on('discord:threadCreate', this.handleDiscordThreadCreate.bind(this));
    this.on('discord:threadUpdate', this.handleDiscordThreadUpdate.bind(this));
    this.on('discord:threadDelete', this.handleDiscordThreadDelete.bind(this));

    // Reaction role events
    this.on('reactionrole:add', this.handleReactionRoleAdd.bind(this));
    this.on('reactionrole:remove', this.handleReactionRoleRemove.bind(this));

    // Rich Presence events
    this.on('richpresence:update', this.handleRichPresenceUpdate.bind(this));

    // Audio events
    this.on('ts:audio:packet', this.handleTSAudioPacket.bind(this));
    this.on('discord:audio:packet', this.handleDiscordAudioPacket.bind(this));

    // Mention mapping events
    this.on('mention:ts_poke', this.handleMentionTSPoke.bind(this));

    // Command bridge events
    this.on('command:execute', this.handleCommandExecute.bind(this));

    // Reaction events
    this.on('reaction:sync', this.handleReactionSync.bind(this));

    // Discord reaction events -> chat sync
    this.on('discord:reactionAdd', (reaction, user) => this.chatSync?.handleDiscordReactionAdd?.(reaction, user.id));
    this.on('discord:reactionRemove', (reaction, user) => this.chatSync?.handleDiscordReactionRemove?.(reaction, user.id));
  }

  /**
   * Get current bridge state
   */
  getState(): BridgeState {
    return this.state;
  }

  /**
   * Check if bridge is fully connected
   */
  isConnected(): boolean {
    return this.state === 'connected';
  }

  /**
   * Initialize and start the bridge
   */
  async start(): Promise<void> {
    if (this.state !== 'disconnected') {
      logger.warn({ state: this.state }, 'Bridge already started');
      return;
    }

    this.setState('connecting');
    logger.info({}, 'Starting bridge components...');

    try {
      // Initialize components in order
      await this.initializeTeamSpeak();
      await this.initializeDiscord();
      await this.initializeAudioPipeline();
      await this.initializeChatSync();
      await this.initializeUserManager();
      await this.loadPersistentState();

      // Start health checks
      this.startHealthChecks();

      this.setState('connected');
      this.reconnectAttempts = 0;
      logger.info({}, 'Bridge started successfully');
      this.emit('bridge.ready');
    } catch (error) {
      this.setState('error');
      logger.error('Failed to start bridge');
      throw error;
    }
  }

  /**
   * Stop the bridge gracefully
   */
  async stop(): Promise<void> {
    logger.info('Stopping bridge...');
    this.setState('disconnected');

    // Clear timers
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }

    // Stop audio pipeline
    if (this.audioPipeline) {
      this.audioPipeline.stopPlayback();
      this.audioPipeline.destroy();
      this.audioPipeline = null;
      logger.info('Audio pipeline stopped');
    }

    // Disconnect clients
    if (this.teamspeakClient) {
      await this.teamspeakClient.disconnect();
      this.tsConnected = false;
      this.tsConnectedUsers = 0;
    }
    if (this.discordClient) {
      await this.discordClient.disconnect();
      this.dcConnected = false;
      this.dcConnectedUsers = 0;
    }

    this.emitRichPresenceUpdate();

    // Stop user manager
    if (this.userManager) {
      // User manager cleanup would go here if needed
      this.userManager = null;
      logger.info('User manager stopped');
    }

    // Stop components
    await this.shutdownComponents();

    // Save state
    await this.savePersistentState();

    logger.info('Bridge stopped');
    this.emit('bridge.stopped');
  }

  /**
   * Restart the bridge
   */
  async restart(): Promise<void> {
    logger.info('Restarting bridge...');
    await this.stop();
    await this.start();
  }

  // ========================================================================
  // Component Initialization (Stubs - to be implemented)
  // ========================================================================

  private async initializeTeamSpeak(): Promise<void> {
    logger.info('Initializing TeamSpeak client...');
    this.teamspeakClient = createTS3QueryClient({
      host: this.config.teamspeak.host,
      port: this.config.teamspeak.port,
      username: this.config.teamspeak.username,
      password: this.config.teamspeak.password,
      serverId: Number(this.config.teamspeak.serverId),
      nickname: this.config.teamspeak.nickname,
      reconnectInterval: this.config.teamspeak.reconnectInterval,
      maxReconnectAttempts: this.config.teamspeak.maxReconnectAttempts,
    });

    // Forward TS events to bridge core
    const { tsEventEmitter } = await import('../teamspeak/events/index.js');
    // @ts-expect-error - EventEmitter type inference issue with string literal event names
    tsEventEmitter.on('client:connect', (event: any) => { void this.emit('ts:client:connect', event); });
    // @ts-expect-error - EventEmitter type inference issue with string literal event names
    tsEventEmitter.on('client:disconnect', (event: any) => { void this.emit('ts:client:disconnect', event); });
    // @ts-expect-error - EventEmitter type inference issue with string literal event names
    tsEventEmitter.on('client:move', (event: any) => { void this.emit('ts:client:move', event); });
    // @ts-expect-error - EventEmitter type inference issue with string literal event names
    tsEventEmitter.on('client:talk', (event: any) => { void this.emit('ts:client:talk', event); });
    // @ts-expect-error - EventEmitter type inference issue with string literal event names
    tsEventEmitter.on('chat:message', (event: any) => { void this.emit('ts:chat:message', event); });

    await this.teamspeakClient.connect();
    this.tsConnected = true;
    this.tsConnectedUsers = (this.teamspeakClient as any).getTSClients?.()?.length || 0;
    this.emitRichPresenceUpdate();
    logger.info({}, 'TeamSpeak client connected');
  }

  private async initializeDiscord(): Promise<void> {
    logger.info('Initializing Discord client...');
    this.discordClient = createDiscordClient({
      token: this.config.discord.token,
      clientId: this.config.discord.clientId,
      guildId: this.config.discord.guildId,
      intents: this.config.discord.intents,
    });

    // Register built-in commands
    const { registerBuiltinCommands } = await import('../discord/index.js');
    registerBuiltinCommands(this.discordClient);

    this.discordClient.on('messageCreate', (message: any) => this.emit('discord:messageCreate', message));
    this.discordClient.on('messageUpdate', (oldMsg: any, newMsg: any) => this.emit('discord:messageUpdate', oldMsg, newMsg));
    this.discordClient.on('messageDelete', (message: any) => this.emit('discord:messageDelete', message));
    this.discordClient.on('voiceStateUpdate', (oldState: any, newState: any) => this.emit('discord:voiceStateUpdate', oldState, newState));
    this.discordClient.on('reactionAdd', (reaction: any, user: any) => this.emit('discord:reactionAdd', reaction, user));
    this.discordClient.on('reactionRemove', (reaction: any, user: any) => this.emit('discord:reactionRemove', reaction, user));
    // Forward Reaction Role events
    this.discordClient.on('reactionrole:add', (data: any) => this.emit('reactionrole:add', data));
    this.discordClient.on('reactionrole:remove', (data: any) => this.emit('reactionrole:remove', data));
    // Forward Rich Presence updates
    this.discordClient.on('richpresence:update', (data: any) => this.emit('richpresence:update', data));
    this.discordClient.on('threadCreate', (thread) => this.emit('discord:threadCreate', thread));
    this.discordClient.on('threadUpdate', (oldThread: any, newThread: any) => this.emit('discord:threadUpdate', oldThread, newThread));
    this.discordClient.on('threadDelete', (thread) => this.emit('discord:threadDelete', thread));
    this.discordClient.on('guildMemberAdd', (member) => this.emit('discord:guildMemberAdd', member));
    this.discordClient.on('guildMemberRemove', (member) => this.emit('discord:guildMemberRemove', member));
    this.discordClient.on('guildMemberUpdate', (oldMember: any, newMember: any) => this.emit('discord:guildMemberUpdate', oldMember, newMember));

    await this.discordClient.connect();
    this.dcConnected = true;
    this.emitRichPresenceUpdate();
    logger.info({}, 'Discord client connected');
  }

  private async initializeAudioPipeline(): Promise<void> {
    logger.info('Initializing audio pipeline...');
    try {
      const audioConfig: AudioPipelineConfig = {
        sampleRate: this.config.audio.sampleRate,
        frameSize: this.config.audio.frameSize,
        channels: this.config.audio.channels,
        bitrate: this.config.audio.bitrate,
        opus: {
          application: 'voip',
          fec: this.config.audio.vadEnabled, // Using vadEnabled as FEC flag
          dtx: true,
          complexity: 10,
          packetLoss: 0,
        },
        vad: {
          enabled: this.config.audio.vadEnabled,
          threshold: this.config.audio.vadThreshold,
          minSpeechFrames: 3,
          minSilenceFrames: 10,
          adaptive: true,
        },
        noiseSuppression: {
          enabled: this.config.audio.noiseSuppressionEnabled,
          mode: 'auto',
          strength: this.config.audio.noiseSuppressionLevel,
        },
        adaptiveBitrate: {
          enabled: this.config.audio.adaptiveBitrate,
          minBitrate: 16000,
          maxBitrate: 128000,
          initialBitrate: this.config.audio.bitrate,
        },
        mixer: {
          enabled: true,
          maxInputs: 50,
          agc: true,
          limiter: true,
          vadAware: true,
          maxActiveSpeakers: 3,
        },
        jitterBuffer: {
          enabled: true,
          minBufferSize: 3,
          maxBufferSize: 50,
          targetBufferSize: Math.max(3, Math.floor(this.config.audio.jitterBufferMs / 20)),
          adaptive: true,
          concealment: true,
        },
        recording: {
          enabled: false,
          format: 'wav',
          multiTrack: true,
          maxFileSize: 100 * 1024 * 1024,
          maxDuration: 3600,
        },
      };

      this.audioPipeline = await createAudioPipeline(audioConfig);

      // Start playback for Discord output
      this.audioPipeline.startPlayback();

      logger.info({}, 'Audio pipeline initialized successfully');

      // Start audio processing loop
      this.startAudioProcessing();
    } catch (error) {
      logger.error({}, 'Failed to initialize audio pipeline');
      // Don't throw - audio pipeline is optional for basic functionality
    }
  }

  private async initializeChatSync(): Promise<void> {
    logger.info('Initializing chat synchronization...');
    // ChatSync already initialized in constructor
    if (this.chatSync) {
      this.chatSync.setChannelMappings(this.channelMappings);

      // Build mention mappings from user links
      const mentionMappings = new Map<string, { discordUserId: string; tsUniqueId: string; tsNickname: string }>();
      for (const link of this.userLinks.values()) {
        if (link.active && link.discordId && link.tsUniqueId) {
          mentionMappings.set(link.discordId, {
            discordUserId: link.discordId,
            tsUniqueId: link.tsUniqueId,
            tsNickname: link.tsNickname,
          });
        }
      }
      this.chatSync.setMentionMappings(mentionMappings);

      // Register built-in bridge commands
      this.registerBuiltinCommands();

      logger.info({
        channelMappings: this.channelMappings.size,
        mentionMappings: mentionMappings.size,
      }, 'Chat synchronization initialized');
    }
  }

  private async initializeUserManager(): Promise<void> {
    logger.info({}, 'Initializing user manager...');
    try {
      this.userManager = createUserManager(this.config);

      // Initialize with TS and Discord clients
      await this.userManager.initialize(this.teamspeakClient, this.discordClient);

      // Forward user manager events to bridge
      if (this.userManager) {
        this.userManager.on('user:linked', (link) => this.emit('user:linked', link));
        this.userManager.on('user:unlinked', (linkId) => this.emit('user:unlinked', linkId));
        this.userManager.on('role:mapped', (mapping) => this.emit('role:mapped', mapping));
        this.userManager.on('role:unmapped', (mappingId) => this.emit('role:unmapped', mappingId));
        this.userManager.on('permission:synced', (channelId) => this.emit('permission:synced', channelId));
        this.userManager.on('nickname:synced', (platform, name) => this.emit('nickname:synced', platform, name));
        this.userManager.on('avatar:synced', (platform, url) => this.emit('avatar:synced', platform, url));
        this.userManager.on('presence:synced', (platform, status) => this.emit('presence:synced', platform, status));
        this.userManager.on('moderation:ban', (platform, userId, reason) => this.emit('moderation:ban', platform, userId, reason));
        this.userManager.on('moderation:kick', (platform, userId, reason) => this.emit('moderation:kick', platform, userId, reason));
        this.userManager.on('moderation:unban', (platform, userId) => this.emit('moderation:unban', platform, userId));

        // Forward user manager events to chat sync for mention mapping updates
        this.userManager.on('user:linked', (link) => {
          const mentionMappings = new Map<string, { discordUserId: string; tsUniqueId: string; tsNickname: string }>();
          for (const l of this.userLinks.values()) {
            if (l.active && l.discordId && l.tsUniqueId) {
              mentionMappings.set(l.discordId, {
                discordUserId: l.discordId,
                tsUniqueId: l.tsUniqueId,
                tsNickname: l.tsNickname,
              });
            }
          }
          this.chatSync?.setMentionMappings(mentionMappings);
        });

        logger.info({}, 'User manager initialized successfully');
      }
    } catch (error) {
      logger.error({}, 'Failed to initialize user manager');
      // Don't throw - user manager is optional for basic functionality
    }
  }

  /**
   * Register built-in bridge commands
   */
  private registerBuiltinCommands(): void {
    // Help command
    this.registerCommand('help', async () => {
      const commands = Array.from(this.commandRegistry.entries())
        .map(([name, cmd]) => `!${name} - ${cmd.description}`)
        .join('\n');
      return `Available bridge commands:\n${commands}`;
    }, 'Show available bridge commands', ['ts', 'dc']);

    // Ping command
    this.registerCommand('ping', async () => '🏓 Pong! Bridge is alive.', 'Check bridge connectivity', ['ts', 'dc']);

    // Info command
    this.registerCommand('info', async () => {
      return `🌉 TeamSpeak ↔ Discord Bridge\n` +
        `TS Users: ${this.tsConnectedUsers} | DC Users: ${this.dcConnectedUsers}\n` +
        `TS Connected: ${this.tsConnected ? '✅' : '❌'} | DC Connected: ${this.dcConnected ? '✅' : '❌'}\n` +
        `Channels Mapped: ${this.channelMappings.size} | Users Linked: ${this.userLinks.size}`;
    }, 'Show bridge status', ['ts', 'dc']);

    // Users command
    this.registerCommand('users', async () => {
      const tsUsers = Array.from(this.connectedTSClients.values()).map(c => c.clientNickname).join(', ') || 'None';
      // @ts-expect-error - DiscordGuildMember.user property exists at runtime
      const dcUsers = Array.from(this.connectedDiscordUsers.values()).map(u => u.member?.user?.username || 'Unknown').join(', ') || 'None';
      return `📋 TeamSpeak (${this.connectedTSClients.size}): ${tsUsers}\n📋 Discord (${this.connectedDiscordUsers.size}): ${dcUsers}`;
    }, 'List connected users', ['ts', 'dc']);

    // Channels command
    this.registerCommand('channels', async () => {
      const mappings = Array.from(this.channelMappings.values())
        .map(m => `TS:${m.tsChannelId} ↔ DC:${m.discordChannelId} (${m.type})`)
        .join('\n') || 'None';
      return `Mapped channels:\n${mappings}`;
    }, 'List channel mappings', ['ts', 'dc']);

    // Poke command (Discord only - mentions handled separately)
    this.registerCommand('poke', async (args, context) => {
      if (context.platform !== 'discord') return 'Poke command only works from Discord';
      // Handled by mention system
      return 'Use @mention to poke a TeamSpeak user';
    }, 'Poke a TeamSpeak user (use @mention)', ['dc']);

    logger.info({ count: this.commandRegistry.size }, 'Built-in bridge commands registered');
  }

  
  private async loadPersistentState(): Promise<void> {
    logger.info('Loading persistent state...');
    // TODO: Load user links, channel mappings from database
  }

  private async savePersistentState(): Promise<void> {
    logger.info({}, 'Saving persistent state...');
    // TODO: Save user links, channel mappings to database
  }

  private async shutdownComponents(): Promise<void> {
    logger.info({}, 'Shutting down components...');
    // TODO: Gracefully disconnect all components
  }

  // ========================================================================
  // TeamSpeak Event Handlers
  // ========================================================================

  private handleTSClientConnect(event: BridgeEvents): void {
    if (event.type !== 'ts.client.connect') return;
    const client = event.payload as TSClient;

    this.connectedTSClients.set(client.clid, client);
    this.tsConnectedUsers = this.connectedTSClients.size;
    this.tsConnected = this.tsConnectedUsers > 0;
    logger.debug({ clid: client.clid, nickname: client.clientNickname }, 'TeamSpeak client connected');

    // Check for linked Discord user
    const link = this.findUserLinkByTS(client.clientUniqueIdentifier);
    if (link) {
      this.handleLinkedUserConnect(link, client);
    }

    this.emit('user.joined', { platform: 'teamspeak', client });
    this.emitRichPresenceUpdate();
  }

  private handleTSClientDisconnect(event: BridgeEvents): void {
    if (event.type !== 'ts.client.disconnect') return;
    const { clid, reasonId, reasonMsg } = event.payload as { clid: string; reasonId: number; reasonMsg: string };

    const client = this.connectedTSClients.get(clid);
    this.connectedTSClients.delete(clid);
    this.tsConnectedUsers = this.connectedTSClients.size;
    this.tsConnected = this.tsConnectedUsers > 0;

    logger.debug({ clid, reasonId, reasonMsg }, 'TeamSpeak client disconnected');

    if (client) {
      this.emit('user.left', { platform: 'teamspeak', client, reason: reasonMsg });
    }
    this.emitRichPresenceUpdate();
  }

  private handleTSClientMove(event: BridgeEvents): void {
    if (event.type !== 'ts.client.move') return;
    const { clid, fromCid, toCid } = event.payload as { clid: string; fromCid: string; toCid: string };

    const client = this.connectedTSClients.get(clid);
    if (client) {
      client.cid = toCid;
      logger.debug({ clid, fromCid, toCid }, 'TeamSpeak client moved');
      this.emit('user.moved', { platform: 'teamspeak', client, fromCid, toCid });
    }
  }

  private handleTSClientTalk(event: BridgeEvents): void {
    if (event.type !== 'ts.client.talk') return;
    const { clid, talking } = event.payload as { clid: string; talking: boolean };

    const client = this.connectedTSClients.get(clid);
    if (client) {
      client.clientIsTalking = talking;
      // Forward audio to Discord if linked
      if (talking) {
        this.emit('audio.start', { platform: 'teamspeak', client });
      } else {
        this.emit('audio.stop', { platform: 'teamspeak', client });
      }
    }
  }

  /**
   * Handle TeamSpeak audio packet from a client
   */
  private handleTSAudioPacket(event: BridgeEvents): void {
    if (event.type !== 'ts.audio.packet') return;
    const { clid, pcm, sequence, timestamp } = event.payload as {
      clid: string;
      pcm: Float32Array;
      sequence?: number;
      timestamp?: number;
    };

    const client = this.connectedTSClients.get(clid);
    if (!client) return;

    // Process through audio pipeline
    if (this.audioPipeline) {
      this.audioPipeline.processTSFrame(clid, pcm, sequence, timestamp).catch(error => {
        logger.error({ clid, error: String(error) }, 'TS audio frame processing failed');
      });
    }

    // Record packet for network monitoring
    if (sequence !== undefined) {
      this.audioPipeline?.recordPacket(sequence, timestamp ?? Date.now());
    }
  }

  /**
   * Handle Discord audio packet from a user
   */
  private handleDiscordAudioPacket(event: BridgeEvents): void {
    if (event.type !== 'discord.audio.packet') return;
    const { userId, opusData, sequence } = event.payload as {
      userId: string;
      opusData: Uint8Array;
      sequence?: number;
    };

    // Process through audio pipeline
    if (this.audioPipeline) {
      this.audioPipeline.processDiscordFrame(userId, opusData, sequence).catch(error => {
        logger.error({ userId, error: String(error) }, 'Discord audio frame processing failed');
      });
    }

    // Record packet for network monitoring
    if (sequence !== undefined) {
      this.audioPipeline?.recordPacket(sequence, Date.now());
    }
  }

  /**
   * Process mixed audio output and send to Discord
   * Called periodically from audio processing loop
   */
  async processAudioOutput(): Promise<void> {
    if (!this.audioPipeline || !this.discordClient) return;

    try {
      // Get VAD results for active speakers
      const vadResults = new Map<string, { isSpeech: boolean; probability: number }>();

      // Get mixed audio
      const mixedAudio = this.audioPipeline.getMixedOutput(vadResults);
      if (!mixedAudio) return;

      // Encode to Opus
      const opusData = this.audioPipeline.encodeToOpus(mixedAudio);

      // Send to Discord voice channel
      const voiceHandler = this.discordClient.getVoiceHandler();
      if (voiceHandler && voiceHandler.isConnected?.(this.config.discord.guildId)) {
        // The voice handler would handle sending Opus frames
        // This is a placeholder - actual implementation depends on voice handler API
        // @ts-expect-error - sendOpusFrame method exists at runtime
        voiceHandler.sendOpusFrame?.(opusData);
      }

      // Update network stats from audio pipeline
      const audioStats = this.audioPipeline.getStats();
      if (audioStats?.networkMonitor) {
        this.audioPipeline.updateNetworkStats(audioStats.networkMonitor);
      }
    } catch (error) {
      logger.error({ error: String(error) }, 'Audio output processing failed');
    }
  }

  /**
   * Start audio processing loop
   */
  startAudioProcessing(): void {
    if (this.audioPipeline) {
      // Audio processing happens at frame rate (50fps = 20ms)
      setInterval(() => {
        this.processAudioOutput().catch(error => {
          logger.error({ error: String(error) }, 'Audio processing loop error');
        });
      }, 20);
      logger.info({}, 'Audio processing loop started');
    }
  }

  private handleTSChatMessage(event: BridgeEvents): void {
    if (event.type !== 'ts.chat.message') return;
    const { clid, message, targetMode, target } = event.payload as { clid: string; message: string; targetMode: number; target: string };

    const client = this.connectedTSClients.get(clid);
    if (client) {
      logger.debug({ clid, message: message.substring(0, 50) }, 'TeamSpeak chat message');
      // Forward to chat sync for processing
      this.chatSync?.handleTSMessage(clid, message, client, targetMode, target);
    }
  }

  // ========================================================================
  // Discord Event Handlers
  // ========================================================================

  private handleDiscordVoiceStateUpdate(event: BridgeEvents): void {
    if (event.type !== 'discord.voiceStateUpdate') return;
    const { oldState, newState } = event.payload as { oldState: DiscordVoiceState | null; newState: DiscordVoiceState | null };

    const userId = newState?.userId || oldState?.userId;
    if (!userId) return;

    if (newState?.channelId && !oldState?.channelId) {
      // User joined voice channel
      this.connectedDiscordUsers.set(userId, newState);
      this.dcConnectedUsers = this.connectedDiscordUsers.size;
      this.dcConnected = this.dcConnectedUsers > 0;
      logger.debug({ userId, channelId: newState.channelId }, 'Discord user joined voice');

      // Check for linked TS user
      const link = this.findUserLinkByDiscord(userId);
      if (link) {
        this.handleLinkedUserVoiceJoin(link, newState);
      }

      this.emit('user.joined', { platform: 'discord', userId, channelId: newState.channelId });
      this.emitRichPresenceUpdate();
    } else if (!newState?.channelId && oldState?.channelId) {
      // User left voice channel
      this.connectedDiscordUsers.delete(userId);
      this.dcConnectedUsers = this.connectedDiscordUsers.size;
      this.dcConnected = this.dcConnectedUsers > 0;
      logger.debug({ userId }, 'Discord user left voice');

      this.emit('user.left', { platform: 'discord', userId });
      this.emitRichPresenceUpdate();
    } else if (newState?.channelId && oldState?.channelId && newState.channelId !== oldState.channelId) {
      // User moved channels
      logger.debug({ userId, from: oldState.channelId, to: newState.channelId }, 'Discord user moved voice');
      this.emit('user.moved', { platform: 'discord', userId, from: oldState.channelId, to: newState.channelId });
    }
  }

  private handleDiscordMessageCreate(event: BridgeEvents): void {
    if (event.type !== 'discord.messageCreate') return;
    const message = event.payload.message;

    // Ignore bot messages
    if (message.authorId === this.config.discord.clientId) return;

    logger.debug({ channelId: message.channelId, authorId: message.authorId }, 'Discord message created');
    // Forward to chat sync for processing
    this.chatSync?.handleDiscordMessage({
      id: message.id,
      content: message.content,
      authorId: message.authorId,
      authorName: 'Unknown', // author.username not available in payload
      channelId: message.channelId,
      guildId: message.guildId ?? undefined,
      timestamp: message.timestamp,
      editedTimestamp: message.editedTimestamp,
      embeds: message.embeds,
      attachments: message.attachments,
      mentions: message.mentions,
      referencedMessage: message.referencedMessage,
    });
  }

  private handleDiscordMessageUpdate(event: BridgeEvents): void {
    if (event.type !== 'discord.messageUpdate') return;
    const newMessage = event.payload.newMessage;
    this.chatSync?.handleDiscordMessageEdit({
      id: newMessage.id,
      content: newMessage.content,
      channelId: newMessage.channelId,
    });
  }

  private handleDiscordMessageDelete(event: BridgeEvents): void {
    if (event.type !== 'discord.messageDelete') return;
    this.chatSync?.handleDiscordMessageDelete(event.payload.id);
  }

  // ========================================================================
  // Chat Sync Event Handlers
  // ========================================================================

  private handleTSChatMessageFromSync(event: any): void {
    const { clid, message, targetMode, target } = event.payload;
    const tsClient = this.connectedTSClients.get(clid);
    if (tsClient) {
      this.chatSync?.handleTSMessage(clid, message, tsClient, targetMode, target);
    }
  }

  private handleDiscordMessageFromSync(event: any): void {
    const message = event.payload;
    this.chatSync?.handleDiscordMessage(message);
  }

  private handleSendToDiscord(data: { channelId: string; content: string }): void {
    // Forward to Discord client via bot
    this.emit('send:discord', data);
  }

  private handleSendToTeamSpeak(data: { channelId: string; content: string }): void {
    // Forward to TeamSpeak client
    this.emit('send:teamspeak', data);
  }

  private handleDiscordEdit(data: { dcMessageId: string; newContent: string }): void {
    this.emit('edit:discord', data);
  }

  private handleDiscordDelete(data: { dcMessageId: string }): void {
    this.emit('delete:discord', data);
  }

  private handleTSEdit(data: { tsMessageId: string; newContent: string }): void {
    this.emit('edit:teamspeak', data);
  }

  private handleTSDelete(data: { tsMessageId: string }): void {
    this.emit('delete:teamspeak', data);
  }

  // ========================================================================
  // Thread Event Handlers
  // ========================================================================

  private handleThreadMappingCreate(data: { tsChannelId: string; discordChannelId: string; type: string; threadNamePrefix: string }): void {
    const now = new Date();
    const mapping = {
      id: `thread-${data.tsChannelId}-${now.getTime()}`,
      tsChannelId: data.tsChannelId,
      discordChannelId: data.discordChannelId,
      type: 'text' as const,
      syncMessages: true,
      syncUsers: true,
      syncPermissions: false,
      createdAt: now,
      updatedAt: now,
      active: true,
    };
    this.channelMappings.set(data.tsChannelId, mapping);
    logger.info({ tsChannelId: data.tsChannelId, discordChannelId: data.discordChannelId }, 'Thread mapping created');
  }

  private handleThreadMappingRemove(data: { tsChannelId: string }): void {
    this.channelMappings.delete(data.tsChannelId);
    logger.info({ tsChannelId: data.tsChannelId }, 'Thread mapping removed');
  }

  private async handleThreadSync(data: { tsChannelId: string }): Promise<void> {
    logger.info({ tsChannelId: data.tsChannelId }, 'Thread sync requested');
    // TODO: Implement thread sync - create/update Discord threads for TS channel activity
    this.emit('thread:sync:complete', { tsChannelId: data.tsChannelId });
  }

  private handleDiscordThreadCreate(event: { thread: any }): void {
    // Handle new thread created in Discord
    logger.debug({ threadId: event.thread.id, parentId: event.thread.parentId }, 'Discord thread created');
    this.emit('thread:created', event);
  }

  private handleDiscordThreadUpdate(event: { oldThread: any; newThread: any }): void {
    // Handle thread updates in Discord
    logger.debug({ threadId: event.newThread.id }, 'Discord thread updated');
    this.emit('thread:updated', event);
  }

  private handleDiscordThreadDelete(event: { thread: any }): void {
    // Handle thread deletion in Discord
    logger.debug({ threadId: event.thread.id }, 'Discord thread deleted');
    this.emit('thread:deleted', event);
  }

  // ========================================================================
  // Reaction Role Event Handlers
  // ========================================================================

  private handleReactionRoleAdd(data: {
    userId: string;
    tsUniqueId: string;
    tsGroupName: string;
    emoji: string;
    messageId: string;
    channelId: string;
  }): void {
    logger.info({ ...data }, 'Reaction role add requested');

    // Find the linked user
    const link = this.findUserLinkByDiscord(data.userId);
    if (!link) {
      logger.warn({ userId: data.userId }, 'No linked user found for reaction role add');
      return;
    }

    // Find the TeamSpeak client
    const tsClient = this.connectedTSClients.get(link.tsUniqueId);
    if (!tsClient) {
      logger.warn({ tsUniqueId: link.tsUniqueId }, 'TeamSpeak client not connected for reaction role');
      return;
    }

    // TODO: Implement actual TeamSpeak server group assignment
    // This would require sending a command to the TeamSpeak server
    logger.info({
      userId: data.userId,
      tsUniqueId: data.tsUniqueId,
      tsGroupName: data.tsGroupName,
      emoji: data.emoji,
    }, 'Reaction role add requested');

    // Emit event for TeamSpeak client to handle the actual group assignment
    this.emit('ts:reactionrole:add', {
      clid: this.getClientIdByUniqueId(data.tsUniqueId),
      groupName: data.tsGroupName,
    });
  }

  private handleReactionRoleRemove(data: {
    userId: string;
    tsUniqueId: string;
    tsGroupName: string;
    emoji: string;
    messageId: string;
    channelId: string;
  }): void {
    logger.info({ ...data }, 'Reaction role remove requested');

    // Find the linked user
    const link = this.findUserLinkByDiscord(data.userId);
    if (!link) {
      logger.warn({ userId: data.userId }, 'No linked user found for reaction role remove');
      return;
    }

    // Find the TeamSpeak client
    const tsClient = this.connectedTSClients.get(link.tsUniqueId);
    if (!tsClient) {
      logger.warn({ tsUniqueId: link.tsUniqueId }, 'TeamSpeak client not connected for reaction role remove');
      return;
    }

    // TODO: Implement actual TeamSpeak server group removal
    logger.info({
      userId: data.userId,
      tsUniqueId: data.tsUniqueId,
      tsGroupName: data.tsGroupName,
      emoji: data.emoji,
    }, 'Reaction role remove requested');

    // Emit event for TeamSpeak client to handle the actual group removal
    this.emit('ts:reactionrole:remove', {
      clid: this.getClientIdByUniqueId(data.tsUniqueId),
      groupName: data.tsGroupName,
    });
  }

  private getClientIdByUniqueId(tsUniqueId: string): string | undefined {
    for (const [clid, client] of this.connectedTSClients) {
      if (client.clientUniqueIdentifier === tsUniqueId) {
        return clid;
      }
    }
    return undefined;
  }

  // ========================================================================
  // Mention Mapping Event Handlers
  // ========================================================================

  /**
   * Handle Discord mention -> TeamSpeak poke
   */
  private handleMentionTSPoke(data: { discordUserId: string; tsUniqueId: string }): void {
    logger.info({ ...data }, 'Mention -> TS poke requested');

    // Find the linked user
    const link = this.findUserLinkByDiscord(data.discordUserId);
    if (!link || link.tsUniqueId !== data.tsUniqueId) {
      logger.warn({ discordUserId: data.discordUserId }, 'No valid linked user for mention poke');
      return;
    }

    // Find the TeamSpeak client
    const tsClient = this.connectedTSClients.get(link.tsUniqueId);
    if (!tsClient) {
      logger.warn({ tsUniqueId: link.tsUniqueId }, 'TeamSpeak client not connected for mention poke');
      return;
    }

    // Send poke via TeamSpeak client
    if (this.teamspeakClient) {
      // @ts-ignore - TS3QueryClient should have pokeClient method
      this.teamspeakClient.pokeClient?.(link.tsUniqueId, `You were mentioned by ${link.discordUsername} on Discord`);
    }

    logger.info({ tsUniqueId: link.tsUniqueId, clid: tsClient.clid }, 'TS poke sent for mention');
  }

  // ========================================================================
  // Command Bridge Event Handlers
  // ========================================================================

  /**
   * Command registry for bridge commands
   */
  private commandRegistry: Map<string, { handler: (args: string[], context: CommandContext) => Promise<string>; description: string; platforms: ('ts' | 'dc')[] }> = new Map();

  /**
   * Register a bridge command
   */
  registerCommand(name: string, handler: (args: string[], context: CommandContext) => Promise<string>, description: string, platforms: ('ts' | 'dc')[] = ['ts', 'dc']): void {
    this.commandRegistry.set(name.toLowerCase(), { handler, description, platforms });
    logger.debug({ name, platforms }, 'Bridge command registered');
  }

  /**
   * Handle command execution from chat sync
   */
  private async handleCommandExecute(data: { platform: 'teamspeak' | 'discord'; command: string; args: string[] }): Promise<void> {
    const { platform, command, args } = data;
    const cmd = command.toLowerCase();

    const registered = this.commandRegistry.get(cmd);
    if (!registered) {
      logger.debug({ command: cmd }, 'Unknown bridge command');
      return;
    }

    // Map platform to internal format
    const internalPlatform = platform === 'teamspeak' ? 'ts' : 'dc';

    // Check platform permission
    if (!registered.platforms.includes(internalPlatform)) {
      logger.debug({ command: cmd, platform }, 'Command not allowed on this platform');
      return;
    }

    try {
      // Build context
      const context: CommandContext = {
        platform,
        userId: '', // Would be populated from event
        username: '',
      };

      const result = await registered.handler(args, context);
      if (result) {
        // Send result back to originating platform
        if (platform === 'teamspeak') {
          await this.sendTSMessage(1, this.config.teamspeak.serverId || '1', result);
        } else {
          await this.sendDiscordMessage(this.config.discord.guildId || '', result);
        }
      }
    } catch (error) {
      logger.error({ command: cmd, error: String(error) }, 'Command execution failed');
    }
  }

  /**
   * Handle reaction sync between platforms
   */
  private handleReactionSync(data: { source: 'discord' | 'teamspeak'; messageId: string; emoji: string }): void {
    logger.debug({ ...data }, 'Reaction sync');
    // Could implement cross-platform reaction sync
    this.emit(`reaction:sync:${data.source}`, data);
  }

  // ========================================================================
  // Rich Presence Event Handlers
  // ========================================================================

  private handleRichPresenceUpdate(data: {
    tsConnectedUsers?: number;
    dcConnectedUsers?: number;
    tsChannelsActive?: number;
    tsConnected?: boolean;
    dcConnected?: boolean;
  }): void {
    // Update Discord client's rich presence
    if (this.discordClient) {
      // @ts-ignore - discordClient has updateRichPresence method
      this.discordClient.updateRichPresence(data);
    }
  }

  /**
   * Emit rich presence update with current bridge state
   */
  private emitRichPresenceUpdate(): void {
    this.emit('richpresence:update', {
      tsConnectedUsers: this.tsConnectedUsers,
      dcConnectedUsers: this.dcConnectedUsers,
      tsChannelsActive: this.tsChannelsActive,
      tsConnected: this.tsConnected,
      dcConnected: this.dcConnected,
    });
  }

  // ========================================================================
  // Linked User Handling
  // ========================================================================

  private findUserLinkByTS(tsUniqueId: string): UserLink | undefined {
    for (const link of this.userLinks.values()) {
      if (link.tsUniqueId === tsUniqueId && link.active) {
        return link;
      }
    }
    return undefined;
  }

  private findUserLinkByDiscord(discordId: string): UserLink | undefined {
    for (const link of this.userLinks.values()) {
      if (link.discordId === discordId && link.active) {
        return link;
      }
    }
    return undefined;
  }

  private handleLinkedUserConnect(link: UserLink, tsClient: TSClient): void {
    logger.info({
      discordId: link.discordId,
      tsUniqueId: link.tsUniqueId,
    }, 'Linked user connected to TeamSpeak');
    // TODO: Notify Discord, update presence
  }

  private handleLinkedUserVoiceJoin(link: UserLink, voiceState: DiscordVoiceState): void {
    logger.info({
      discordId: link.discordId,
      channelId: voiceState.channelId,
    }, 'Linked user joined Discord voice');
    // TODO: Connect TS audio to Discord voice channel
  }

  // ========================================================================
  // State Management
  // ========================================================================

  private setState(state: BridgeState): void {
    const oldState = this.state;
    this.state = state;
    logger.debug({ from: oldState, to: state }, 'Bridge state changed');
    this.emit('state.change', { from: oldState, to: state });
  }

  private startHealthChecks(): void {
    this.healthCheckTimer = setInterval(() => {
      this.performHealthCheck();
    }, this.config.bridge.healthCheckInterval);
  }

  private async performHealthCheck(): Promise<void> {
    // TODO: Implement health checks for all components
    // - TeamSpeak connection
    // - Discord gateway
    // - Database connectivity
    // - Redis connectivity
    // - Memory usage
    this.emit('health.check', { timestamp: new Date(), state: this.state });
  }

  // ========================================================================
  // Public API
  // ========================================================================

  /**
   * Get connected TeamSpeak clients
   */
  getTSClients(): TSClient[] {
    return Array.from(this.connectedTSClients.values());
  }

  /**
   * Get connected Discord users in voice
   */
  getDiscordVoiceUsers(): DiscordVoiceState[] {
    return Array.from(this.connectedDiscordUsers.values());
  }

  /**
   * Get channel mappings
   */
  getChannelMappings(): ChannelMapping[] {
    return Array.from(this.channelMappings.values());
  }

  /**
   * Send message to TeamSpeak
   */
  async sendTSMessage(targetMode: number, target: string, message: string): Promise<void> {
    if (this.teamspeakClient) {
      // @ts-ignore
      await this.teamspeakClient.sendMessage(targetMode, target, message);
    } else {
      logger.warn({}, 'TeamSpeak client not initialized');
    }
  }

  /**
   * Send message to Discord
   */
  async sendDiscordMessage(channelId: string, content: string): Promise<void> {
    if (this.discordClient) {
      await this.discordClient.sendMessage(channelId, content);
    } else {
      logger.warn({}, 'Discord client not initialized');
    }
  }

  /**
   * Move TeamSpeak client
   */
  async moveTSClient(clid: string, cid: string): Promise<void> {
    // TODO: Implement via TeamSpeak client
    logger.debug({ clid, cid }, 'Moving TS client');
  }

  /**
   * Move Discord user
   */
  async moveDiscordUser(userId: string, channelId: string): Promise<void> {
    // TODO: Implement via Discord client
    logger.debug({ userId, channelId }, 'Moving Discord user');
  }
  // ========================================================================
  // User Management Public API
  // ========================================================================

  /**
   * Get user manager instance
   */
  getUserManager(): UserManager | null {
    return this.userManager;
  }

  /**
   * Get all user links
   */
  getUserLinks(): UserLink[] {
    return this.userManager?.getUserLinks() ?? Array.from(this.userLinks.values());
  }

  /**
   * Get user link by ID
   */
  getUserLink(linkId: string): UserLink | undefined {
    return this.userManager?.getUserLink(linkId) ?? this.userLinks.get(linkId);
  }

  /**
   * Get user link by TeamSpeak unique ID
   */
  getUserLinkByTS(tsUniqueId: string): UserLink | undefined {
    return this.userManager?.getUserLinkByTS(tsUniqueId) ?? this.findUserLinkByTS(tsUniqueId);
  }

  /**
   * Get user link by Discord ID
   */
  getUserLinkByDiscord(discordId: string): UserLink | undefined {
    return this.userManager?.getUserLinkByDiscord(discordId) ?? this.findUserLinkByDiscord(discordId);
  }

  /**
   * Create a new user link
   */
  async createUserLink(link: Omit<UserLink, 'id' | 'linkedAt' | 'lastSyncedAt' | 'active'>): Promise<UserLink> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.createUserLink(link);
  }

  /**
   * Delete a user link
   */
  async deleteUserLink(linkId: string): Promise<boolean> {
    if (!this.userManager) {
      return false;
    }
    return this.userManager.deleteUserLink(linkId);
  }

  /**
   * Get all role mappings
   */
  getRoleMappings(): RoleMapping[] {
    return this.userManager?.getRoleMappings() ?? [];
  }

  /**
   * Create a role mapping
   */
  async createRoleMapping(mapping: Omit<RoleMapping, 'id' | 'createdAt' | 'updatedAt'>): Promise<RoleMapping> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.createRoleMapping(mapping);
  }

  /**
   * Delete a role mapping
   */
  async deleteRoleMapping(mappingId: string): Promise<boolean> {
    if (!this.userManager) {
      return false;
    }
    return this.userManager.deleteRoleMapping(mappingId);
  }

  /**
   * Sync channel permissions
   */
  async syncChannelPermissions(channelMapping: ChannelMapping): Promise<void> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.syncChannelPermissions(channelMapping);
  }

  /**
   * Sync all channel permissions
   */
  async syncAllChannelPermissions(channelMappings: ChannelMapping[]): Promise<void> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.syncAllChannelPermissions(channelMappings);
  }

  /**
   * Ban a user on both platforms
   */
  async banUser(link: UserLink, reason: string, moderatorId: string): Promise<void> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.banUser(link, reason, moderatorId);
  }

  /**
   * Kick a user on both platforms
   */
  async kickUser(link: UserLink, reason: string, moderatorId: string): Promise<void> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.kickUser(link, reason, moderatorId);
  }

  /**
   * Unban a user on both platforms
   */
  async unbanUser(link: UserLink, moderatorId: string): Promise<void> {
    if (!this.userManager) {
      throw new Error('User manager not initialized');
    }
    return this.userManager.unbanUser(link, moderatorId);
  }
}

// Export singleton instance
export const bridgeCore = new BridgeCore();