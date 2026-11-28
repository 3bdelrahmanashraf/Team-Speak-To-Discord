"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigSchema = exports.WebDashboardConfigSchema = exports.RedisConfigSchema = exports.DatabaseConfigSchema = exports.BridgeConfigSchema = exports.UserConfigSchema = exports.ChatConfigSchema = exports.AudioConfigSchema = exports.TeamSpeakConfigSchema = exports.DiscordConfigSchema = void 0;
const zod_1 = require("zod");
/**
 * Configuration schema for TeamSpeak to Discord Bridge
 * Validated at startup using Zod
 */
exports.DiscordConfigSchema = zod_1.z.object({
    token: zod_1.z.string().min(1, 'Discord bot token is required'),
    clientId: zod_1.z.string().min(1, 'Discord client ID is required'),
    guildId: zod_1.z.string().min(1, 'Discord guild ID is required'),
    intents: zod_1.z.array(zod_1.z.string()).default([
        'Guilds',
        'GuildMembers',
        'GuildVoiceStates',
        'GuildMessages',
        'MessageContent',
        'GuildMessageReactions',
        'DirectMessages',
        'DirectMessageReactions',
    ]),
});
exports.TeamSpeakConfigSchema = zod_1.z.object({
    host: zod_1.z.string().min(1, 'TeamSpeak host is required'),
    queryPort: zod_1.z.number().int().positive().default(10011),
    sshPort: zod_1.z.number().int().positive().optional(),
    username: zod_1.z.string().min(1, 'TeamSpeak username is required'),
    password: zod_1.z.string().min(1, 'TeamSpeak password is required'),
    serverId: zod_1.z.number().int().positive().default(1),
    nickname: zod_1.z.string().default('Discord Bridge'),
    useTS5: zod_1.z.boolean().default(false),
    ts5WebsocketPort: zod_1.z.number().int().positive().optional(),
    reconnectInterval: zod_1.z.number().int().positive().default(5000),
    maxReconnectAttempts: zod_1.z.number().int().positive().default(10),
});
exports.AudioConfigSchema = zod_1.z.object({
    quality: zod_1.z.enum(['low', 'medium', 'high', 'ultra']).default('high'),
    bitrate: zod_1.z.number().int().positive().default(64000),
    sampleRate: zod_1.z.number().int().positive().default(48000),
    channels: zod_1.z.number().int().positive().max(2).default(1),
    frameSize: zod_1.z.number().int().positive().default(960),
    vadEnabled: zod_1.z.boolean().default(true),
    vadThreshold: zod_1.z.number().min(0).max(1).default(0.5),
    noiseSuppressionEnabled: zod_1.z.boolean().default(true),
    noiseSuppressionLevel: zod_1.z.number().int().min(0).max(3).default(2),
    jitterBufferMs: zod_1.z.number().int().positive().default(100),
    adaptiveBitrate: zod_1.z.boolean().default(true),
    opusApplication: zod_1.z.enum(['voip', 'audio', 'restricted-lowdelay']).default('voip'),
});
exports.ChatConfigSchema = zod_1.z.object({
    syncEnabled: zod_1.z.boolean().default(true),
    syncInterval: zod_1.z.number().int().positive().default(1000),
    maxMessageLength: zod_1.z.number().int().positive().default(2000),
    embedLinks: zod_1.z.boolean().default(true),
    embedImages: zod_1.z.boolean().default(true),
    showTimestamps: zod_1.z.boolean().default(true),
    showUserBadges: zod_1.z.boolean().default(true),
    threadMapping: zod_1.z.boolean().default(true),
    mentionMapping: zod_1.z.boolean().default(true),
    commandPrefix: zod_1.z.string().default('!'),
    ignoredChannels: zod_1.z.array(zod_1.z.string()).default([]),
});
exports.UserConfigSchema = zod_1.z.object({
    linkEnabled: zod_1.z.boolean().default(true),
    nicknameSync: zod_1.z.boolean().default(true),
    avatarSync: zod_1.z.boolean().default(false),
    roleMapping: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).default({}),
    permissionSync: zod_1.z.boolean().default(true),
    presenceSync: zod_1.z.boolean().default(true),
    banSync: zod_1.z.boolean().default(true),
    kickSync: zod_1.z.boolean().default(true),
});
exports.BridgeConfigSchema = zod_1.z.object({
    logLevel: zod_1.z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
    syncInterval: zod_1.z.number().int().positive().default(5000),
    healthCheckInterval: zod_1.z.number().int().positive().default(30000),
    maxConcurrentUsers: zod_1.z.number().int().positive().default(100),
    rateLimit: zod_1.z.object({
        windowMs: zod_1.z.number().int().positive().default(60000),
        maxRequests: zod_1.z.number().int().positive().default(100),
    }),
    encryption: zod_1.z.object({
        enabled: zod_1.z.boolean().default(true),
        key: zod_1.z.string().optional(),
    }),
});
exports.DatabaseConfigSchema = zod_1.z.object({
    url: zod_1.z.string().url().default('postgresql://bridge:password@localhost:5432/teamspeak_discord_bridge'),
    poolSize: zod_1.z.number().int().positive().default(10),
    ssl: zod_1.z.boolean().default(false),
});
exports.RedisConfigSchema = zod_1.z.object({
    url: zod_1.z.string().url().default('redis://localhost:6379'),
    keyPrefix: zod_1.z.string().default('tsdc:'),
    connectionTimeout: zod_1.z.number().int().positive().default(10000),
});
exports.WebDashboardConfigSchema = zod_1.z.object({
    enabled: zod_1.z.boolean().default(true),
    port: zod_1.z.number().int().positive().default(3000),
    host: zod_1.z.string().default('0.0.0.0'),
    corsOrigins: zod_1.z.array(zod_1.z.string()).default(['http://localhost:3000']),
    sessionSecret: zod_1.z.string().min(32).optional(),
    discordOAuth: zod_1.z.object({
        clientId: zod_1.z.string().optional(),
        clientSecret: zod_1.z.string().optional(),
        callbackUrl: zod_1.z.string().url().optional(),
    }).optional(),
});
exports.ConfigSchema = zod_1.z.object({
    discord: exports.DiscordConfigSchema,
    teamspeak: exports.TeamSpeakConfigSchema,
    audio: exports.AudioConfigSchema,
    chat: exports.ChatConfigSchema,
    user: exports.UserConfigSchema,
    bridge: exports.BridgeConfigSchema,
    database: exports.DatabaseConfigSchema,
    redis: exports.RedisConfigSchema,
    webDashboard: exports.WebDashboardConfigSchema,
    environment: zod_1.z.enum(['development', 'staging', 'production']).default('development'),
});
//# sourceMappingURL=schema.js.map