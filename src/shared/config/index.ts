/**
 * Configuration Management for TeamSpeak to Discord Bridge
 * Loads, validates, and provides access to configuration
 */

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfigSchema, type Config, type DiscordConfig, type TeamSpeakConfig, type AudioConfig, type ChatConfig, type UserConfig, type BridgeConfig, type DatabaseConfig, type RedisConfig, type WebDashboardConfig, type Environment } from './schema.js';
import { fileURLToPath } from 'node:url';

// Re-export types
export type { Config, DiscordConfig, TeamSpeakConfig, AudioConfig, ChatConfig, UserConfig, BridgeConfig, DatabaseConfig, RedisConfig, WebDashboardConfig, Environment };

// Type assertion helpers for config sections
export function getTeamSpeakConfig(config: Config): TeamSpeakConfig {
  return config.teamspeak as TeamSpeakConfig;
}

export function getDiscordConfig(config: Config): DiscordConfig {
  return config.discord as DiscordConfig;
}

export function getAudioConfig(config: Config): AudioConfig {
  return config.audio as AudioConfig;
}

export function getChatConfig(config: Config): ChatConfig {
  return config.chat as ChatConfig;
}

export function getUserConfig(config: Config): UserConfig {
  return config.user as UserConfig;
}

export function getBridgeConfig(config: Config): BridgeConfig {
  return config.bridge as BridgeConfig;
}

export function getDatabaseConfig(config: Config): DatabaseConfig {
  return config.database as DatabaseConfig;
}

export function getRedisConfig(config: Config): RedisConfig {
  return config.redis as RedisConfig;
}

export function getWebDashboardConfig(config: Config): WebDashboardConfig {
  return config.webDashboard as WebDashboardConfig;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');

interface ConfigOptions {
  configPath?: string;
  envPath?: string;
  validate?: boolean;
}

class ConfigManager {
  private static instance: ConfigManager;
  private config: Config | null = null;
  private initialized = false;

  private constructor() {}

  static getInstance(): ConfigManager {
    if (!ConfigManager.instance) {
      ConfigManager.instance = new ConfigManager();
    }
    return ConfigManager.instance;
  }

  /**
   * Load configuration from file and environment variables
   */
  load(options: ConfigOptions = {}): Config {
    if (this.initialized && this.config) {
      return this.config;
    }

    const {
      configPath = resolve(__dirname, '../../config/default.json'),
      envPath = resolve(__dirname, '../../.env'),
      validate = true,
    } = options;

    // Load default config
    let configObject: Record<string, unknown> = {};
    if (existsSync(configPath)) {
      try {
        const fileContent = readFileSync(configPath, 'utf-8');
        configObject = JSON.parse(fileContent);
      } catch (error) {
        throw new Error(`Failed to parse config file ${configPath}: ${error}`);
      }
    }

    // Load environment variables
    if (existsSync(envPath)) {
      this.loadEnvFile(envPath);
    }

    // Merge environment variables (they take precedence)
    const envConfig = this.parseEnvConfig();
    configObject = this.deepMerge(configObject, envConfig);

    // Validate if requested
    if (validate) {
      const result = ConfigSchema.safeParse(configObject);
      if (!result.success) {
        const errors = result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('\n');
        throw new Error(`Configuration validation failed:\n${errors}`);
      }
      this.config = result.data;
    } else {
      this.config = configObject as Config;
    }

    this.initialized = true;
    return this.config;
  }

  /**
   * Get the loaded configuration
   */
  get(): Config {
    if (!this.config) {
      return this.load();
    }
    return this.config as Config;
  }

  /**
   * Get TeamSpeak configuration
   */
  getTeamSpeak(): TeamSpeakConfig {
    return (this.get().teamspeak as TeamSpeakConfig);
  }

  /**
   * Get Discord configuration
   */
  getDiscord(): DiscordConfig {
    return (this.get().discord as DiscordConfig);
  }

  /**
   * Get Audio configuration
   */
  getAudio(): AudioConfig {
    return (this.get().audio as AudioConfig);
  }

  /**
   * Get Chat configuration
   */
  getChat(): ChatConfig {
    return (this.get().chat as ChatConfig);
  }

  /**
   * Get User configuration
   */
  getUser(): UserConfig {
    return (this.get().user as UserConfig);
  }

  /**
   * Get Bridge configuration
   */
  getBridge(): BridgeConfig {
    return (this.get().bridge as BridgeConfig);
  }

  /**
   * Get Database configuration
   */
  getDatabase(): DatabaseConfig {
    return (this.get().database as DatabaseConfig);
  }

  /**
   * Get Redis configuration
   */
  getRedis(): RedisConfig {
    return (this.get().redis as RedisConfig);
  }

  /**
   * Get Web Dashboard configuration
   */
  getWebDashboard(): WebDashboardConfig {
    return (this.get().webDashboard as WebDashboardConfig);
  }

  /**
   * Get environment
   */
  getEnvironment(): Environment {
    return this.get().environment;
  }

  /**
   * Check if running in production
   */
  isProduction(): boolean {
    return this.getEnvironment().nodeEnv === 'production';
  }

  /**
   * Check if running in development
   */
  isDevelopment(): boolean {
    return this.getEnvironment().nodeEnv === 'development';
  }

  /**
   * Reload configuration
   */
  reload(options: ConfigOptions = {}): Config {
    this.initialized = false;
    this.config = null;
    return this.load(options);
  }

  /**
   * Save configuration to .env file
   * Only saves environment-variable-configurable values
   */
  saveToEnv(envPath: string = resolve(__dirname, '../../.env')): void {
    if (!this.config) {
      throw new Error('No configuration loaded to save');
    }

    const lines: string[] = [];
    const config = this.config;

    // Reverse mapping from config paths to env var names
    const PATH_TO_ENV: Record<string, string> = {
      'discord.token': 'DISCORD_TOKEN',
      'discord.clientId': 'DISCORD_CLIENT_ID',
      'discord.guildId': 'DISCORD_GUILD_ID',
      'discord.intents': 'DISCORD_INTENTS',
      'teamspeak.host': 'TS_HOST',
      'teamspeak.queryPort': 'TS_QUERY_PORT',
      'teamspeak.sshPort': 'TS_SSH_PORT',
      'teamspeak.username': 'TS_USERNAME',
      'teamspeak.password': 'TS_PASSWORD',
      'teamspeak.serverId': 'TS_SERVER_ID',
      'teamspeak.nickname': 'TS_NICKNAME',
      'teamspeak.useTS5': 'TS_USE_TS5',
      'teamspeak.ts5WebsocketPort': 'TS5_WEBSOCKET_PORT',
      'teamspeak.reconnectInterval': 'TS_RECONNECT_INTERVAL',
      'teamspeak.maxReconnectAttempts': 'TS_MAX_RECONNECT_ATTEMPTS',
      'audio.quality': 'AUDIO_QUALITY',
      'audio.bitrate': 'AUDIO_BITRATE',
      'audio.sampleRate': 'AUDIO_SAMPLE_RATE',
      'audio.channels': 'AUDIO_CHANNELS',
      'audio.frameSize': 'AUDIO_FRAME_SIZE',
      'audio.vadEnabled': 'AUDIO_VAD_ENABLED',
      'audio.vadThreshold': 'AUDIO_VAD_THRESHOLD',
      'audio.noiseSuppressionEnabled': 'AUDIO_NOISE_SUPPRESSION_ENABLED',
      'audio.noiseSuppressionLevel': 'AUDIO_NOISE_SUPPRESSION_LEVEL',
      'audio.noiseSuppressionMode': 'AUDIO_NOISE_SUPPRESSION_MODE',
      'audio.jitterBufferMs': 'AUDIO_JITTER_BUFFER_MS',
      'audio.adaptiveBitrate': 'AUDIO_ADAPTIVE_BITRATE',
      'audio.opusApplication': 'AUDIO_OPUS_APPLICATION',
      'chat.syncEnabled': 'CHAT_SYNC_ENABLED',
      'chat.syncInterval': 'CHAT_SYNC_INTERVAL',
      'chat.maxMessageLength': 'CHAT_MAX_MESSAGE_LENGTH',
      'chat.embedLinks': 'CHAT_EMBED_LINKS',
      'chat.embedImages': 'CHAT_EMBED_IMAGES',
      'chat.showTimestamps': 'CHAT_SHOW_TIMESTAMPS',
      'chat.showUserBadges': 'CHAT_SHOW_USER_BADGES',
      'chat.threadMapping': 'CHAT_THREAD_MAPPING',
      'chat.mentionMapping': 'CHAT_MENTION_MAPPING',
      'chat.commandPrefix': 'CHAT_COMMAND_PREFIX',
      'chat.ignoredChannels': 'CHAT_IGNORED_CHANNELS',
      'user.linkEnabled': 'USER_LINK_ENABLED',
      'user.nicknameSync': 'USER_NICKNAME_SYNC',
      'user.avatarSync': 'USER_AVATAR_SYNC',
      'user.roleMapping': 'USER_ROLE_MAPPING',
      'user.permissionSync': 'USER_PERMISSION_SYNC',
      'user.presenceSync': 'USER_PRESENCE_SYNC',
      'user.banSync': 'USER_BAN_SYNC',
      'user.kickSync': 'USER_KICK_SYNC',
      'user.linkCommandEnabled': 'USER_LINK_COMMAND_ENABLED',
      'user.autoLinkOnJoin': 'USER_AUTO_LINK_ON_JOIN',
      'bridge.logLevel': 'BRIDGE_LOG_LEVEL',
      'bridge.syncInterval': 'BRIDGE_SYNC_INTERVAL',
      'bridge.healthCheckInterval': 'BRIDGE_HEALTH_CHECK_INTERVAL',
      'bridge.maxConcurrentUsers': 'BRIDGE_MAX_CONCURRENT_USERS',
      'bridge.rateLimit.windowMs': 'BRIDGE_RATE_LIMIT_WINDOW_MS',
      'bridge.rateLimit.maxRequests': 'BRIDGE_RATE_LIMIT_MAX_REQUESTS',
      'bridge.encryption.enabled': 'BRIDGE_ENCRYPTION_ENABLED',
      'bridge.encryption.key': 'BRIDGE_ENCRYPTION_KEY',
      'bridge.reconnectInterval': 'BRIDGE_RECONNECT_INTERVAL',
      'bridge.maxReconnectAttempts': 'BRIDGE_MAX_RECONNECT_ATTEMPTS',
      'database.url': 'DATABASE_URL',
      'database.poolSize': 'DATABASE_POOL_SIZE',
      'database.ssl': 'DATABASE_SSL',
      'redis.url': 'REDIS_URL',
      'redis.keyPrefix': 'REDIS_KEY_PREFIX',
      'redis.connectionTimeout': 'REDIS_CONNECTION_TIMEOUT',
      'webDashboard.enabled': 'WEB_DASHBOARD_ENABLED',
      'webDashboard.port': 'WEB_DASHBOARD_PORT',
      'webDashboard.host': 'WEB_DASHBOARD_HOST',
      'webDashboard.corsOrigins': 'WEB_DASHBOARD_CORS_ORIGINS',
      'webDashboard.sessionSecret': 'WEB_DASHBOARD_SESSION_SECRET',
      'webDashboard.discordOAuth.clientId': 'WEB_DASHBOARD_DISCORD_CLIENT_ID',
      'webDashboard.discordOAuth.clientSecret': 'WEB_DASHBOARD_DISCORD_CLIENT_SECRET',
      'webDashboard.discordOAuth.callbackUrl': 'WEB_DASHBOARD_DISCORD_CALLBACK_URL',
      'environment.nodeEnv': 'NODE_ENV',
    };

    // Helper to get nested value by path
    const getNested = (obj: Record<string, unknown>, path: string): unknown => {
      return path.split('.').reduce((o: unknown, k: string) => (o as Record<string, unknown>)?.[k], obj);
    };

    // Helper to write a path
    const writePath = (path: string, required: boolean = false) => {
      const envKey = PATH_TO_ENV[path];
      if (!envKey) return;
      const value = getNested(config as Record<string, unknown>, path);
      if (value !== undefined && value !== null && value !== '') {
        // Skip sensitive keys that shouldn't be written
        if (['password', 'secret', 'token', 'key'].some(s => path.toLowerCase().includes(s))) {
          lines.push(`${envKey}=${this.stringifyValue(value)} # SENSITIVE`);
        } else {
          lines.push(`${envKey}=${this.stringifyValue(value)}`);
        }
      } else if (required) {
        lines.push(`${envKey}=`);
      }
    };

    // Write header
    lines.push('# TeamSpeak to Discord Bridge Configuration');
    lines.push(`# Generated on ${new Date().toISOString()}`);
    lines.push('');

    // Discord
    lines.push('# Discord Configuration');
    writePath('discord.token', true);
    writePath('discord.clientId', true);
    writePath('discord.guildId', true);
    writePath('discord.intents');
    lines.push('');

    // TeamSpeak
    lines.push('# TeamSpeak Configuration');
    writePath('teamspeak.host', true);
    writePath('teamspeak.queryPort');
    writePath('teamspeak.sshPort');
    writePath('teamspeak.username', true);
    writePath('teamspeak.password', true);
    writePath('teamspeak.serverId');
    writePath('teamspeak.nickname');
    writePath('teamspeak.useTS5');
    writePath('teamspeak.ts5WebsocketPort');
    writePath('teamspeak.reconnectInterval');
    writePath('teamspeak.maxReconnectAttempts');
    lines.push('');

    // Audio
    lines.push('# Audio Configuration');
    writePath('audio.quality');
    writePath('audio.bitrate');
    writePath('audio.sampleRate');
    writePath('audio.channels');
    writePath('audio.frameSize');
    writePath('audio.vadEnabled');
    writePath('audio.vadThreshold');
    writePath('audio.noiseSuppressionEnabled');
    writePath('audio.noiseSuppressionLevel');
    writePath('audio.noiseSuppressionMode');
    writePath('audio.jitterBufferMs');
    writePath('audio.adaptiveBitrate');
    writePath('audio.opusApplication');
    lines.push('');

    // Chat
    lines.push('# Chat Configuration');
    writePath('chat.syncEnabled');
    writePath('chat.syncInterval');
    writePath('chat.maxMessageLength');
    writePath('chat.embedLinks');
    writePath('chat.embedImages');
    writePath('chat.showTimestamps');
    writePath('chat.showUserBadges');
    writePath('chat.threadMapping');
    writePath('chat.mentionMapping');
    writePath('chat.commandPrefix');
    writePath('chat.ignoredChannels');
    lines.push('');

    // User
    lines.push('# User Configuration');
    writePath('user.linkEnabled');
    writePath('user.nicknameSync');
    writePath('user.avatarSync');
    writePath('user.roleMapping');
    writePath('user.permissionSync');
    writePath('user.presenceSync');
    writePath('user.banSync');
    writePath('user.kickSync');
    writePath('user.linkCommandEnabled');
    writePath('user.autoLinkOnJoin');
    lines.push('');

    // Bridge
    lines.push('# Bridge Configuration');
    writePath('bridge.logLevel');
    writePath('bridge.syncInterval');
    writePath('bridge.healthCheckInterval');
    writePath('bridge.maxConcurrentUsers');
    writePath('bridge.rateLimit.windowMs');
    writePath('bridge.rateLimit.maxRequests');
    writePath('bridge.encryption.enabled');
    writePath('bridge.encryption.key');
    writePath('bridge.reconnectInterval');
    writePath('bridge.maxReconnectAttempts');
    lines.push('');

    // Database
    lines.push('# Database Configuration');
    writePath('database.url');
    writePath('database.poolSize');
    writePath('database.ssl');
    lines.push('');

    // Redis
    lines.push('# Redis Configuration');
    writePath('redis.url');
    writePath('redis.keyPrefix');
    writePath('redis.connectionTimeout');
    lines.push('');

    // Web Dashboard
    lines.push('# Web Dashboard Configuration');
    writePath('webDashboard.enabled');
    writePath('webDashboard.port');
    writePath('webDashboard.host');
    writePath('webDashboard.corsOrigins');
    writePath('webDashboard.sessionSecret');
    writePath('webDashboard.discordOAuth.clientId');
    writePath('webDashboard.discordOAuth.clientSecret');
    writePath('webDashboard.discordOAuth.callbackUrl');
    lines.push('');

    // Environment
    lines.push('# Environment');
    writePath('bridge.logLevel');
    writePath('environment.nodeEnv');
    lines.push('');

    writeFileSync(envPath, lines.join('\n'), 'utf-8');

    // Reload to pick up changes
    this.reload();
  }

  /**
   * Stringify value for .env file
   */
  private stringifyValue(value: unknown): string {
    if (typeof value === 'string') {
      // Escape special characters
      return value.includes(' ') || value.includes('=') || value.includes('#')
        ? `"${value.replace(/"/g, '\\"')}"`
        : value;
    }
    if (typeof value === 'boolean' || typeof value === 'number') {
      return String(value);
    }
    if (Array.isArray(value)) {
      return JSON.stringify(value);
    }
    if (typeof value === 'object' && value !== null) {
      return JSON.stringify(value);
    }
    return String(value);
  }

  /**
   * Load .env file into process.env
   */
  private loadEnvFile(path: string): void {
    const content = readFileSync(path, 'utf-8');
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        const value = valueParts.join('=').trim();
        // Remove surrounding quotes if present
        const cleanValue = value.replace(/^["']|["']$/g, '');
        if (!process.env[key.trim()]) {
          process.env[key.trim()] = cleanValue;
        }
      }
    }
  }

  /**
   * Parse environment variables into config object using explicit mapping
   */
  private parseEnvConfig(): Record<string, unknown> {
    const config: {
      discord: object;
      teamspeak: object;
      audio: object;
      chat: object;
      user: object;
      bridge: object;
      database: object;
      redis: object;
      webDashboard: object;
      environment: object;
    } = {
      discord: {},
      teamspeak: {},
      audio: {},
      chat: {},
      user: {},
      bridge: {},
      database: {},
      redis: {},
      webDashboard: {},
      environment: { logLevel: 'info', nodeEnv: 'development' },
    };

    // Explicit mapping from env vars to config paths (camelCase matching schema)
    const ENV_MAP: Record<string, string[]> = {
      // Discord
      DISCORD_TOKEN: ['discord', 'token'],
      DISCORD_CLIENT_ID: ['discord', 'clientId'],
      DISCORD_GUILD_ID: ['discord', 'guildId'],
      DISCORD_INTENTS: ['discord', 'intents'],

      // TeamSpeak
      TS_HOST: ['teamspeak', 'host'],
      TS_QUERY_PORT: ['teamspeak', 'queryPort'],
      TS_SSH_PORT: ['teamspeak', 'sshPort'],
      TS_USERNAME: ['teamspeak', 'username'],
      TS_PASSWORD: ['teamspeak', 'password'],
      TS_SERVER_ID: ['teamspeak', 'serverId'],
      TS_NICKNAME: ['teamspeak', 'nickname'],
      TS_USE_TS5: ['teamspeak', 'useTS5'],
      TS5_WEBSOCKET_PORT: ['teamspeak', 'ts5WebsocketPort'],
      TS_RECONNECT_INTERVAL: ['teamspeak', 'reconnectInterval'],
      TS_MAX_RECONNECT_ATTEMPTS: ['teamspeak', 'maxReconnectAttempts'],

      // Audio
      AUDIO_QUALITY: ['audio', 'quality'],
      AUDIO_BITRATE: ['audio', 'bitrate'],
      AUDIO_SAMPLE_RATE: ['audio', 'sampleRate'],
      AUDIO_CHANNELS: ['audio', 'channels'],
      AUDIO_FRAME_SIZE: ['audio', 'frameSize'],
      AUDIO_VAD_ENABLED: ['audio', 'vadEnabled'],
      AUDIO_VAD_THRESHOLD: ['audio', 'vadThreshold'],
      AUDIO_NOISE_SUPPRESSION_ENABLED: ['audio', 'noiseSuppressionEnabled'],
      AUDIO_NOISE_SUPPRESSION_LEVEL: ['audio', 'noiseSuppressionLevel'],
      AUDIO_NOISE_SUPPRESSION_MODE: ['audio', 'noiseSuppressionMode'],
      AUDIO_JITTER_BUFFER_MS: ['audio', 'jitterBufferMs'],
      AUDIO_ADAPTIVE_BITRATE: ['audio', 'adaptiveBitrate'],
      AUDIO_OPUS_APPLICATION: ['audio', 'opusApplication'],

      // Chat
      CHAT_SYNC_ENABLED: ['chat', 'syncEnabled'],
      CHAT_SYNC_INTERVAL: ['chat', 'syncInterval'],
      CHAT_MAX_MESSAGE_LENGTH: ['chat', 'maxMessageLength'],
      CHAT_EMBED_LINKS: ['chat', 'embedLinks'],
      CHAT_EMBED_IMAGES: ['chat', 'embedImages'],
      CHAT_SHOW_TIMESTAMPS: ['chat', 'showTimestamps'],
      CHAT_SHOW_USER_BADGES: ['chat', 'showUserBadges'],
      CHAT_THREAD_MAPPING: ['chat', 'threadMapping'],
      CHAT_MENTION_MAPPING: ['chat', 'mentionMapping'],
      CHAT_COMMAND_PREFIX: ['chat', 'commandPrefix'],
      CHAT_IGNORED_CHANNELS: ['chat', 'ignoredChannels'],

      // User
      USER_LINK_ENABLED: ['user', 'linkEnabled'],
      USER_NICKNAME_SYNC: ['user', 'nicknameSync'],
      USER_AVATAR_SYNC: ['user', 'avatarSync'],
      USER_ROLE_MAPPING: ['user', 'roleMapping'],
      USER_PERMISSION_SYNC: ['user', 'permissionSync'],
      USER_PRESENCE_SYNC: ['user', 'presenceSync'],
      USER_BAN_SYNC: ['user', 'banSync'],
      USER_KICK_SYNC: ['user', 'kickSync'],
      USER_LINK_COMMAND_ENABLED: ['user', 'linkCommandEnabled'],
      USER_AUTO_LINK_ON_JOIN: ['user', 'autoLinkOnJoin'],

      // Bridge
      BRIDGE_LOG_LEVEL: ['bridge', 'logLevel'],
      BRIDGE_SYNC_INTERVAL: ['bridge', 'syncInterval'],
      BRIDGE_HEALTH_CHECK_INTERVAL: ['bridge', 'healthCheckInterval'],
      BRIDGE_MAX_CONCURRENT_USERS: ['bridge', 'maxConcurrentUsers'],
      BRIDGE_RATE_LIMIT_WINDOW_MS: ['bridge', 'rateLimit', 'windowMs'],
      BRIDGE_RATE_LIMIT_MAX_REQUESTS: ['bridge', 'rateLimit', 'maxRequests'],
      BRIDGE_ENCRYPTION_ENABLED: ['bridge', 'encryption', 'enabled'],
      BRIDGE_ENCRYPTION_KEY: ['bridge', 'encryption', 'key'],
      BRIDGE_RECONNECT_INTERVAL: ['bridge', 'reconnectInterval'],
      BRIDGE_MAX_RECONNECT_ATTEMPTS: ['bridge', 'maxReconnectAttempts'],

      // Database
      DATABASE_URL: ['database', 'url'],
      DATABASE_POOL_SIZE: ['database', 'poolSize'],
      DATABASE_SSL: ['database', 'ssl'],

      // Redis
      REDIS_URL: ['redis', 'url'],
      REDIS_KEY_PREFIX: ['redis', 'keyPrefix'],
      REDIS_CONNECTION_TIMEOUT: ['redis', 'connectionTimeout'],

      // Web Dashboard
      WEB_DASHBOARD_ENABLED: ['webDashboard', 'enabled'],
      WEB_DASHBOARD_PORT: ['webDashboard', 'port'],
      WEB_DASHBOARD_HOST: ['webDashboard', 'host'],
      WEB_DASHBOARD_CORS_ORIGINS: ['webDashboard', 'corsOrigins'],
      WEB_DASHBOARD_SESSION_SECRET: ['webDashboard', 'sessionSecret'],
      WEB_DASHBOARD_DISCORD_CLIENT_ID: ['webDashboard', 'discordOAuth', 'clientId'],
      WEB_DASHBOARD_DISCORD_CLIENT_SECRET: ['webDashboard', 'discordOAuth', 'clientSecret'],
      WEB_DASHBOARD_DISCORD_CALLBACK_URL: ['webDashboard', 'discordOAuth', 'callbackUrl'],

      // Environment
      NODE_ENV: ['environment', 'nodeEnv'],
    };

    // Handle array values (comma-separated)
    const ARRAY_KEYS = new Set([
      'DISCORD_INTENTS',
      'CHAT_IGNORED_CHANNELS',
      'WEB_DASHBOARD_CORS_ORIGINS',
    ]);

    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue;

      const path = ENV_MAP[key];
      if (!path) continue;

      let parsedValue: unknown = value;
      if (ARRAY_KEYS.has(key)) {
        parsedValue = value.split(',').map(v => v.trim()).filter(v => v);
      } else {
        // Pass the dot-notation path for string-key detection
        parsedValue = this.parseValue(value, path.join('.'));
      }

      // Special handling for NODE_ENV -> environment.nodeEnv
      if (key === 'NODE_ENV') {
        (config.environment as Record<string, unknown>)['nodeEnv'] = value;
        continue;
      }

      this.setNested(config, path, parsedValue);
    }

    return config;
  }

  /**
   * Parse string value to appropriate type
   */
  private parseValue(value: string, key?: string): unknown {
    // Keys that should always be strings (never parsed as numbers)
    const STRING_KEYS = new Set([
      'discord.clientId',
      'discord.guildId',
      'teamspeak.serverId',
      'webDashboard.discordOAuth.clientId',
      'webDashboard.discordOAuth.clientSecret',
    ]);

    // If this key should be a string, return as-is
    if (key && STRING_KEYS.has(key)) {
      return value;
    }

    // Try to parse as JSON first
    try {
      const parsed = JSON.parse(value);
      // If it's a number but the original looks like an ID (all digits, > 15 chars), keep as string
      if (typeof parsed === 'number' && /^\d{16,}$/.test(value.trim())) {
        return value;
      }
      return parsed;
    } catch {
      // Return as string
      return value;
    }
  }

  /**
   * Set nested property using dot notation (e.g., 'bridge.rateLimit.windowMs')
   */
  private setNested(obj: object, path: string[], value: unknown): void {
    let current: Record<string, unknown> = obj as Record<string, unknown>;

    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      if (key === undefined) continue;
      if (!(key in current) || typeof current[key] !== 'object' || current[key] === null) {
        current[key] = {};
      }
      current = current[key] as Record<string, unknown>;
    }

    const lastKey = path[path.length - 1];
    if (lastKey !== undefined) {
      current[lastKey] = value;
    }
  }

  /**
   * Deep merge two objects
   */
  private deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
    const result = { ...target };

    for (const key of Object.keys(source)) {
      if (source[key] instanceof Object && key in target && target[key] instanceof Object) {
        result[key] = this.deepMerge(
          target[key] as Record<string, unknown>,
          source[key] as Record<string, unknown>
        );
      } else {
        result[key] = source[key];
      }
    }

    return result;
  }
}

// Export singleton instance
export const configManager = ConfigManager.getInstance();

// Convenience function
export function loadConfig(options?: ConfigOptions): Config {
  return configManager.load(options);
}

export function getConfig(): Config {
  return configManager.get();
}