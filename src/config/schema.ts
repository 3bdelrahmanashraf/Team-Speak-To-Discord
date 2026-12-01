import { z } from 'zod';

// Discord Configuration
export const DiscordConfigSchema = z.object({
  token: z.string().min(1),
  clientId: z.string().min(1),
  guildId: z.string().min(1),
  intents: z.array(z.string()).default([]),
});

// TeamSpeak Configuration
export const TeamSpeakConfigSchema = z.object({
  host: z.string().min(1),
  port: z.number().int().positive().default(10011),
  username: z.string().min(1).default('serveradmin'),
  password: z.string().min(1),
  serverId: z.string().min(1).default('1'),
  nickname: z.string().min(1).default('BridgeBot'),
  reconnectInterval: z.number().int().positive().default(5000),
  maxReconnectAttempts: z.number().int().positive().default(10),
});

// Audio Configuration
export const AudioConfigSchema = z.object({
  quality: z.enum(['low', 'medium', 'high', 'ultra']).default('high'),
  bitrate: z.number().int().positive().default(64000),
  sampleRate: z.number().int().positive().default(48000),
  channels: z.number().int().positive().default(2),
  frameSize: z.number().int().positive().default(960),
  vadEnabled: z.boolean().default(true),
  vadThreshold: z.number().min(0).max(1).default(0.5),
  noiseSuppressionEnabled: z.boolean().default(true),
  noiseSuppressionLevel: z.number().min(0).max(100).default(50),
  noiseSuppressionMode: z.enum(['auto', 'spectral', 'rnnoise', 'webrtc']).default('auto'),
  jitterBufferMs: z.number().int().nonnegative().default(20),
  adaptiveBitrate: z.boolean().default(true),
});

// Chat Configuration
export const ChatConfigSchema = z.object({
  syncEnabled: z.boolean().default(true),
  maxMessageLength: z.number().int().positive().optional(),
  showUserBadges: z.boolean().default(true),
  showTimestamps: z.boolean().default(true),
  embedImages: z.boolean().default(true),
});

// User Configuration
export const UserConfigSchema = z.object({
  linkCommandEnabled: z.boolean().default(true),
  autoLinkOnJoin: z.boolean().default(false),
});

// Bridge Configuration
export const BridgeConfigSchema = z.object({
  maxConcurrentUsers: z.number().int().positive().default(100),
  healthCheckInterval: z.number().int().positive().default(30000),
  reconnectInterval: z.number().int().positive().default(5000),
  maxReconnectAttempts: z.number().int().positive().default(10),
  logLevel: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

// Database Configuration
export const DatabaseConfigSchema = z.object({
  url: z.string().url().default('postgresql://bridge:password@localhost:5432/teamspeak_discord_bridge'),
});

// Redis Configuration
export const RedisConfigSchema = z.object({
  url: z.string().url().default('redis://localhost:6379'),
});

// Web Dashboard Configuration
export const WebDashboardConfigSchema = z.object({
  enabled: z.boolean().default(true),
  port: z.number().int().positive().default(5456),
  host: z.string().default('0.0.0.0'),
});

// Environment Configuration
export const EnvironmentConfigSchema = z.object({
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  logLevel: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

// Main Configuration Schema
export const ConfigSchema = z.object({
  discord: DiscordConfigSchema,
  teamspeak: TeamSpeakConfigSchema,
  audio: AudioConfigSchema,
  chat: ChatConfigSchema,
  user: UserConfigSchema,
  bridge: BridgeConfigSchema,
  database: DatabaseConfigSchema,
  redis: RedisConfigSchema,
  webDashboard: WebDashboardConfigSchema,
  environment: EnvironmentConfigSchema,
});

export type DiscordConfig = z.infer<typeof DiscordConfigSchema>;
export type TeamSpeakConfig = z.infer<typeof TeamSpeakConfigSchema>;
export type AudioConfig = z.infer<typeof AudioConfigSchema>;
export type ChatConfig = z.infer<typeof ChatConfigSchema>;
export type UserConfig = z.infer<typeof UserConfigSchema>;
export type BridgeConfig = z.infer<typeof BridgeConfigSchema>;
export type DatabaseConfig = z.infer<typeof DatabaseConfigSchema>;
export type RedisConfig = z.infer<typeof RedisConfigSchema>;
export type WebDashboardConfig = z.infer<typeof WebDashboardConfigSchema>;
export type EnvironmentConfig = z.infer<typeof EnvironmentConfigSchema>;
export type Config = z.infer<typeof ConfigSchema>;