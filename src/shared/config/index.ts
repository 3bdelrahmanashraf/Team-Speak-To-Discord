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

    // Helper to write a section
    const writeSection = (prefix: string, obj: Record<string, unknown>, requiredKeys: string[] = []) => {
      for (const [key, value] of Object.entries(obj)) {
        const envKey = `${prefix}${key.toUpperCase()}`;
        if (value !== undefined && value !== null && value !== '') {
          // Skip sensitive keys that shouldn't be written
          if (['password', 'secret', 'token', 'key'].some(s => key.toLowerCase().includes(s))) {
            // Still write but mark as sensitive
            lines.push(`${envKey}=${this.stringifyValue(value)} # SENSITIVE`);
          } else {
            lines.push(`${envKey}=${this.stringifyValue(value)}`);
          }
        } else if (requiredKeys.includes(key)) {
          lines.push(`${envKey}=`);
        }
      }
    };

    // Write header
    lines.push('# TeamSpeak to Discord Bridge Configuration');
    lines.push(`# Generated on ${new Date().toISOString()}`);
    lines.push('');

    // Discord
    lines.push('# Discord Configuration');
    writeSection('DISCORD_', config.discord, ['token', 'clientId', 'guildId']);
    lines.push('');

    // TeamSpeak
    lines.push('# TeamSpeak Configuration');
    writeSection('TS_', config.teamspeak, ['host', 'username', 'password']);
    lines.push('');

    // Audio
    lines.push('# Audio Configuration');
    writeSection('AUDIO_', config.audio);
    lines.push('');

    // Chat
    lines.push('# Chat Configuration');
    writeSection('CHAT_', config.chat);
    lines.push('');

    // User
    lines.push('# User Configuration');
    writeSection('USER_', config.user);
    lines.push('');

    // Bridge
    lines.push('# Bridge Configuration');
    writeSection('BRIDGE_', config.bridge);
    lines.push('');

    // Database
    lines.push('# Database Configuration');
    writeSection('DATABASE_', config.database);
    lines.push('');

    // Redis
    lines.push('# Redis Configuration');
    writeSection('REDIS_', config.redis);
    lines.push('');

    // Web Dashboard
    lines.push('# Web Dashboard Configuration');
    writeSection('WEB_DASHBOARD_', config.webDashboard);
    lines.push('');

    // Environment
    lines.push('# Environment');
    lines.push(`NODE_ENV=${config.environment}`);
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
   * Parse environment variables into config object
   */
  private parseEnvConfig(): Record<string, unknown> {
    const envPrefix = 'DISCORD_';
    const tsPrefix = 'TS_';
    const audioPrefix = 'AUDIO_';
    const chatPrefix = 'CHAT_';
    const userPrefix = 'USER_';
    const bridgePrefix = 'BRIDGE_';
    const dbPrefix = 'DATABASE_';
    const redisPrefix = 'REDIS_';
    const webPrefix = 'WEB_DASHBOARD_';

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
      environment: string;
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
      environment: 'development',
    };

    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue;
      if (key.startsWith(envPrefix)) {
        const subKey = key.slice(envPrefix.length).toLowerCase();
        this.setNested(config.discord, subKey, this.parseValue(value));
      } else if (key.startsWith(tsPrefix)) {
        const subKey = key.slice(tsPrefix.length).toLowerCase();
        this.setNested(config.teamspeak, subKey, this.parseValue(value));
      } else if (key.startsWith(audioPrefix)) {
        const subKey = key.slice(audioPrefix.length).toLowerCase();
        this.setNested(config.audio, subKey, this.parseValue(value));
      } else if (key.startsWith(chatPrefix)) {
        const subKey = key.slice(chatPrefix.length).toLowerCase();
        this.setNested(config.chat, subKey, this.parseValue(value));
      } else if (key.startsWith(userPrefix)) {
        const subKey = key.slice(userPrefix.length).toLowerCase();
        this.setNested(config.user, subKey, this.parseValue(value));
      } else if (key.startsWith(bridgePrefix)) {
        const subKey = key.slice(bridgePrefix.length).toLowerCase();
        this.setNested(config.bridge, subKey, this.parseValue(value));
      } else if (key.startsWith(dbPrefix)) {
        const subKey = key.slice(dbPrefix.length).toLowerCase();
        this.setNested(config.database, subKey, this.parseValue(value));
      } else if (key.startsWith(redisPrefix)) {
        const subKey = key.slice(redisPrefix.length).toLowerCase();
        this.setNested(config.redis, subKey, this.parseValue(value));
      } else if (key.startsWith(webPrefix)) {
        const subKey = key.slice(webPrefix.length).toLowerCase();
        this.setNested(config.webDashboard, subKey, this.parseValue(value));
      } else if (key === 'NODE_ENV') {
        config.environment = value;
      }
    }

    return config;
  }

  /**
   * Parse string value to appropriate type
   */
  private parseValue(value: string): unknown {
    // Try to parse as JSON first
    try {
      return JSON.parse(value);
    } catch {
      // Return as string
      return value;
    }
  }

  /**
   * Set nested property using dot notation
   */
  private setNested(obj: object, path: string, value: unknown): void {
    const keys = path.split('_');
    let current: Record<string, unknown> = obj as Record<string, unknown>;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (key === undefined) continue;
      if (!(key in current) || typeof current[key] !== 'object' || current[key] === null) {
        current[key] = {};
      }
      current = current[key] as Record<string, unknown>;
    }

    const lastKey = keys[keys.length - 1];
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