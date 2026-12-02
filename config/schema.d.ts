import { z } from 'zod';
/**
 * Configuration schema for TeamSpeak to Discord Bridge
 * Validated at startup using Zod
 */
export declare const DiscordConfigSchema: z.ZodObject<{
    token: z.ZodString;
    clientId: z.ZodString;
    guildId: z.ZodString;
    intents: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    token: string;
    clientId: string;
    guildId: string;
    intents: string[];
}, {
    token: string;
    clientId: string;
    guildId: string;
    intents?: string[] | undefined;
}>;
export declare const TeamSpeakConfigSchema: z.ZodObject<{
    host: z.ZodString;
    queryPort: z.ZodDefault<z.ZodNumber>;
    sshPort: z.ZodOptional<z.ZodNumber>;
    username: z.ZodString;
    password: z.ZodString;
    serverId: z.ZodDefault<z.ZodNumber>;
    nickname: z.ZodDefault<z.ZodString>;
    useTS5: z.ZodDefault<z.ZodBoolean>;
    ts5WebsocketPort: z.ZodOptional<z.ZodNumber>;
    reconnectInterval: z.ZodDefault<z.ZodNumber>;
    maxReconnectAttempts: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    host: string;
    username: string;
    password: string;
    serverId: number;
    nickname: string;
    reconnectInterval: number;
    maxReconnectAttempts: number;
    queryPort: number;
    useTS5: boolean;
    sshPort?: number | undefined;
    ts5WebsocketPort?: number | undefined;
}, {
    host: string;
    username: string;
    password: string;
    serverId?: number | undefined;
    nickname?: string | undefined;
    reconnectInterval?: number | undefined;
    maxReconnectAttempts?: number | undefined;
    queryPort?: number | undefined;
    sshPort?: number | undefined;
    useTS5?: boolean | undefined;
    ts5WebsocketPort?: number | undefined;
}>;
export declare const AudioConfigSchema: z.ZodObject<{
    quality: z.ZodDefault<z.ZodEnum<["low", "medium", "high", "ultra"]>>;
    bitrate: z.ZodDefault<z.ZodNumber>;
    sampleRate: z.ZodDefault<z.ZodNumber>;
    channels: z.ZodDefault<z.ZodNumber>;
    frameSize: z.ZodDefault<z.ZodNumber>;
    vadEnabled: z.ZodDefault<z.ZodBoolean>;
    vadThreshold: z.ZodDefault<z.ZodNumber>;
    noiseSuppressionEnabled: z.ZodDefault<z.ZodBoolean>;
    noiseSuppressionLevel: z.ZodDefault<z.ZodNumber>;
    jitterBufferMs: z.ZodDefault<z.ZodNumber>;
    adaptiveBitrate: z.ZodDefault<z.ZodBoolean>;
    opusApplication: z.ZodDefault<z.ZodEnum<["voip", "audio", "restricted-lowdelay"]>>;
}, "strip", z.ZodTypeAny, {
    quality: "low" | "medium" | "high" | "ultra";
    bitrate: number;
    sampleRate: number;
    channels: number;
    frameSize: number;
    vadEnabled: boolean;
    vadThreshold: number;
    noiseSuppressionEnabled: boolean;
    noiseSuppressionLevel: number;
    jitterBufferMs: number;
    adaptiveBitrate: boolean;
    opusApplication: "audio" | "voip" | "restricted-lowdelay";
}, {
    quality?: "low" | "medium" | "high" | "ultra" | undefined;
    bitrate?: number | undefined;
    sampleRate?: number | undefined;
    channels?: number | undefined;
    frameSize?: number | undefined;
    vadEnabled?: boolean | undefined;
    vadThreshold?: number | undefined;
    noiseSuppressionEnabled?: boolean | undefined;
    noiseSuppressionLevel?: number | undefined;
    jitterBufferMs?: number | undefined;
    adaptiveBitrate?: boolean | undefined;
    opusApplication?: "audio" | "voip" | "restricted-lowdelay" | undefined;
}>;
export declare const ChatConfigSchema: z.ZodObject<{
    syncEnabled: z.ZodDefault<z.ZodBoolean>;
    syncInterval: z.ZodDefault<z.ZodNumber>;
    maxMessageLength: z.ZodDefault<z.ZodNumber>;
    embedLinks: z.ZodDefault<z.ZodBoolean>;
    embedImages: z.ZodDefault<z.ZodBoolean>;
    showTimestamps: z.ZodDefault<z.ZodBoolean>;
    showUserBadges: z.ZodDefault<z.ZodBoolean>;
    threadMapping: z.ZodDefault<z.ZodBoolean>;
    mentionMapping: z.ZodDefault<z.ZodBoolean>;
    commandPrefix: z.ZodDefault<z.ZodString>;
    ignoredChannels: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    syncEnabled: boolean;
    maxMessageLength: number;
    showUserBadges: boolean;
    showTimestamps: boolean;
    embedImages: boolean;
    syncInterval: number;
    embedLinks: boolean;
    threadMapping: boolean;
    mentionMapping: boolean;
    commandPrefix: string;
    ignoredChannels: string[];
}, {
    syncEnabled?: boolean | undefined;
    maxMessageLength?: number | undefined;
    showUserBadges?: boolean | undefined;
    showTimestamps?: boolean | undefined;
    embedImages?: boolean | undefined;
    syncInterval?: number | undefined;
    embedLinks?: boolean | undefined;
    threadMapping?: boolean | undefined;
    mentionMapping?: boolean | undefined;
    commandPrefix?: string | undefined;
    ignoredChannels?: string[] | undefined;
}>;
export declare const UserConfigSchema: z.ZodObject<{
    linkEnabled: z.ZodDefault<z.ZodBoolean>;
    nicknameSync: z.ZodDefault<z.ZodBoolean>;
    avatarSync: z.ZodDefault<z.ZodBoolean>;
    roleMapping: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodString>>;
    permissionSync: z.ZodDefault<z.ZodBoolean>;
    presenceSync: z.ZodDefault<z.ZodBoolean>;
    banSync: z.ZodDefault<z.ZodBoolean>;
    kickSync: z.ZodDefault<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    linkEnabled: boolean;
    nicknameSync: boolean;
    avatarSync: boolean;
    roleMapping: Record<string, string>;
    permissionSync: boolean;
    presenceSync: boolean;
    banSync: boolean;
    kickSync: boolean;
}, {
    linkEnabled?: boolean | undefined;
    nicknameSync?: boolean | undefined;
    avatarSync?: boolean | undefined;
    roleMapping?: Record<string, string> | undefined;
    permissionSync?: boolean | undefined;
    presenceSync?: boolean | undefined;
    banSync?: boolean | undefined;
    kickSync?: boolean | undefined;
}>;
export declare const BridgeConfigSchema: z.ZodObject<{
    logLevel: z.ZodDefault<z.ZodEnum<["trace", "debug", "info", "warn", "error", "fatal"]>>;
    syncInterval: z.ZodDefault<z.ZodNumber>;
    healthCheckInterval: z.ZodDefault<z.ZodNumber>;
    maxConcurrentUsers: z.ZodDefault<z.ZodNumber>;
    rateLimit: z.ZodObject<{
        windowMs: z.ZodDefault<z.ZodNumber>;
        maxRequests: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        windowMs: number;
        maxRequests: number;
    }, {
        windowMs?: number | undefined;
        maxRequests?: number | undefined;
    }>;
    encryption: z.ZodObject<{
        enabled: z.ZodDefault<z.ZodBoolean>;
        key: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        enabled: boolean;
        key?: string | undefined;
    }, {
        enabled?: boolean | undefined;
        key?: string | undefined;
    }>;
}, "strip", z.ZodTypeAny, {
    maxConcurrentUsers: number;
    healthCheckInterval: number;
    logLevel: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
    syncInterval: number;
    rateLimit: {
        windowMs: number;
        maxRequests: number;
    };
    encryption: {
        enabled: boolean;
        key?: string | undefined;
    };
}, {
    rateLimit: {
        windowMs?: number | undefined;
        maxRequests?: number | undefined;
    };
    encryption: {
        enabled?: boolean | undefined;
        key?: string | undefined;
    };
    maxConcurrentUsers?: number | undefined;
    healthCheckInterval?: number | undefined;
    logLevel?: "trace" | "debug" | "info" | "warn" | "error" | "fatal" | undefined;
    syncInterval?: number | undefined;
}>;
export declare const DatabaseConfigSchema: z.ZodObject<{
    url: z.ZodDefault<z.ZodString>;
    poolSize: z.ZodDefault<z.ZodNumber>;
    ssl: z.ZodDefault<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    url: string;
    poolSize: number;
    ssl: boolean;
}, {
    url?: string | undefined;
    poolSize?: number | undefined;
    ssl?: boolean | undefined;
}>;
export declare const RedisConfigSchema: z.ZodObject<{
    url: z.ZodDefault<z.ZodString>;
    keyPrefix: z.ZodDefault<z.ZodString>;
    connectionTimeout: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    url: string;
    keyPrefix: string;
    connectionTimeout: number;
}, {
    url?: string | undefined;
    keyPrefix?: string | undefined;
    connectionTimeout?: number | undefined;
}>;
export declare const WebDashboardConfigSchema: z.ZodObject<{
    enabled: z.ZodDefault<z.ZodBoolean>;
    port: z.ZodDefault<z.ZodNumber>;
    host: z.ZodDefault<z.ZodString>;
    corsOrigins: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    sessionSecret: z.ZodOptional<z.ZodString>;
    discordOAuth: z.ZodOptional<z.ZodObject<{
        clientId: z.ZodOptional<z.ZodString>;
        clientSecret: z.ZodOptional<z.ZodString>;
        callbackUrl: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        clientId?: string | undefined;
        clientSecret?: string | undefined;
        callbackUrl?: string | undefined;
    }, {
        clientId?: string | undefined;
        clientSecret?: string | undefined;
        callbackUrl?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    host: string;
    port: number;
    enabled: boolean;
    corsOrigins: string[];
    sessionSecret?: string | undefined;
    discordOAuth?: {
        clientId?: string | undefined;
        clientSecret?: string | undefined;
        callbackUrl?: string | undefined;
    } | undefined;
}, {
    host?: string | undefined;
    port?: number | undefined;
    enabled?: boolean | undefined;
    corsOrigins?: string[] | undefined;
    sessionSecret?: string | undefined;
    discordOAuth?: {
        clientId?: string | undefined;
        clientSecret?: string | undefined;
        callbackUrl?: string | undefined;
    } | undefined;
}>;
export declare const ConfigSchema: z.ZodObject<{
    discord: z.ZodObject<{
        token: z.ZodString;
        clientId: z.ZodString;
        guildId: z.ZodString;
        intents: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        token: string;
        clientId: string;
        guildId: string;
        intents: string[];
    }, {
        token: string;
        clientId: string;
        guildId: string;
        intents?: string[] | undefined;
    }>;
    teamspeak: z.ZodObject<{
        host: z.ZodString;
        queryPort: z.ZodDefault<z.ZodNumber>;
        sshPort: z.ZodOptional<z.ZodNumber>;
        username: z.ZodString;
        password: z.ZodString;
        serverId: z.ZodDefault<z.ZodNumber>;
        nickname: z.ZodDefault<z.ZodString>;
        useTS5: z.ZodDefault<z.ZodBoolean>;
        ts5WebsocketPort: z.ZodOptional<z.ZodNumber>;
        reconnectInterval: z.ZodDefault<z.ZodNumber>;
        maxReconnectAttempts: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        host: string;
        username: string;
        password: string;
        serverId: number;
        nickname: string;
        reconnectInterval: number;
        maxReconnectAttempts: number;
        queryPort: number;
        useTS5: boolean;
        sshPort?: number | undefined;
        ts5WebsocketPort?: number | undefined;
    }, {
        host: string;
        username: string;
        password: string;
        serverId?: number | undefined;
        nickname?: string | undefined;
        reconnectInterval?: number | undefined;
        maxReconnectAttempts?: number | undefined;
        queryPort?: number | undefined;
        sshPort?: number | undefined;
        useTS5?: boolean | undefined;
        ts5WebsocketPort?: number | undefined;
    }>;
    audio: z.ZodObject<{
        quality: z.ZodDefault<z.ZodEnum<["low", "medium", "high", "ultra"]>>;
        bitrate: z.ZodDefault<z.ZodNumber>;
        sampleRate: z.ZodDefault<z.ZodNumber>;
        channels: z.ZodDefault<z.ZodNumber>;
        frameSize: z.ZodDefault<z.ZodNumber>;
        vadEnabled: z.ZodDefault<z.ZodBoolean>;
        vadThreshold: z.ZodDefault<z.ZodNumber>;
        noiseSuppressionEnabled: z.ZodDefault<z.ZodBoolean>;
        noiseSuppressionLevel: z.ZodDefault<z.ZodNumber>;
        jitterBufferMs: z.ZodDefault<z.ZodNumber>;
        adaptiveBitrate: z.ZodDefault<z.ZodBoolean>;
        opusApplication: z.ZodDefault<z.ZodEnum<["voip", "audio", "restricted-lowdelay"]>>;
    }, "strip", z.ZodTypeAny, {
        quality: "low" | "medium" | "high" | "ultra";
        bitrate: number;
        sampleRate: number;
        channels: number;
        frameSize: number;
        vadEnabled: boolean;
        vadThreshold: number;
        noiseSuppressionEnabled: boolean;
        noiseSuppressionLevel: number;
        jitterBufferMs: number;
        adaptiveBitrate: boolean;
        opusApplication: "audio" | "voip" | "restricted-lowdelay";
    }, {
        quality?: "low" | "medium" | "high" | "ultra" | undefined;
        bitrate?: number | undefined;
        sampleRate?: number | undefined;
        channels?: number | undefined;
        frameSize?: number | undefined;
        vadEnabled?: boolean | undefined;
        vadThreshold?: number | undefined;
        noiseSuppressionEnabled?: boolean | undefined;
        noiseSuppressionLevel?: number | undefined;
        jitterBufferMs?: number | undefined;
        adaptiveBitrate?: boolean | undefined;
        opusApplication?: "audio" | "voip" | "restricted-lowdelay" | undefined;
    }>;
    chat: z.ZodObject<{
        syncEnabled: z.ZodDefault<z.ZodBoolean>;
        syncInterval: z.ZodDefault<z.ZodNumber>;
        maxMessageLength: z.ZodDefault<z.ZodNumber>;
        embedLinks: z.ZodDefault<z.ZodBoolean>;
        embedImages: z.ZodDefault<z.ZodBoolean>;
        showTimestamps: z.ZodDefault<z.ZodBoolean>;
        showUserBadges: z.ZodDefault<z.ZodBoolean>;
        threadMapping: z.ZodDefault<z.ZodBoolean>;
        mentionMapping: z.ZodDefault<z.ZodBoolean>;
        commandPrefix: z.ZodDefault<z.ZodString>;
        ignoredChannels: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        syncEnabled: boolean;
        maxMessageLength: number;
        showUserBadges: boolean;
        showTimestamps: boolean;
        embedImages: boolean;
        syncInterval: number;
        embedLinks: boolean;
        threadMapping: boolean;
        mentionMapping: boolean;
        commandPrefix: string;
        ignoredChannels: string[];
    }, {
        syncEnabled?: boolean | undefined;
        maxMessageLength?: number | undefined;
        showUserBadges?: boolean | undefined;
        showTimestamps?: boolean | undefined;
        embedImages?: boolean | undefined;
        syncInterval?: number | undefined;
        embedLinks?: boolean | undefined;
        threadMapping?: boolean | undefined;
        mentionMapping?: boolean | undefined;
        commandPrefix?: string | undefined;
        ignoredChannels?: string[] | undefined;
    }>;
    user: z.ZodObject<{
        linkEnabled: z.ZodDefault<z.ZodBoolean>;
        nicknameSync: z.ZodDefault<z.ZodBoolean>;
        avatarSync: z.ZodDefault<z.ZodBoolean>;
        roleMapping: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodString>>;
        permissionSync: z.ZodDefault<z.ZodBoolean>;
        presenceSync: z.ZodDefault<z.ZodBoolean>;
        banSync: z.ZodDefault<z.ZodBoolean>;
        kickSync: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        linkEnabled: boolean;
        nicknameSync: boolean;
        avatarSync: boolean;
        roleMapping: Record<string, string>;
        permissionSync: boolean;
        presenceSync: boolean;
        banSync: boolean;
        kickSync: boolean;
    }, {
        linkEnabled?: boolean | undefined;
        nicknameSync?: boolean | undefined;
        avatarSync?: boolean | undefined;
        roleMapping?: Record<string, string> | undefined;
        permissionSync?: boolean | undefined;
        presenceSync?: boolean | undefined;
        banSync?: boolean | undefined;
        kickSync?: boolean | undefined;
    }>;
    bridge: z.ZodObject<{
        logLevel: z.ZodDefault<z.ZodEnum<["trace", "debug", "info", "warn", "error", "fatal"]>>;
        syncInterval: z.ZodDefault<z.ZodNumber>;
        healthCheckInterval: z.ZodDefault<z.ZodNumber>;
        maxConcurrentUsers: z.ZodDefault<z.ZodNumber>;
        rateLimit: z.ZodObject<{
            windowMs: z.ZodDefault<z.ZodNumber>;
            maxRequests: z.ZodDefault<z.ZodNumber>;
        }, "strip", z.ZodTypeAny, {
            windowMs: number;
            maxRequests: number;
        }, {
            windowMs?: number | undefined;
            maxRequests?: number | undefined;
        }>;
        encryption: z.ZodObject<{
            enabled: z.ZodDefault<z.ZodBoolean>;
            key: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            enabled: boolean;
            key?: string | undefined;
        }, {
            enabled?: boolean | undefined;
            key?: string | undefined;
        }>;
    }, "strip", z.ZodTypeAny, {
        maxConcurrentUsers: number;
        healthCheckInterval: number;
        logLevel: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
        syncInterval: number;
        rateLimit: {
            windowMs: number;
            maxRequests: number;
        };
        encryption: {
            enabled: boolean;
            key?: string | undefined;
        };
    }, {
        rateLimit: {
            windowMs?: number | undefined;
            maxRequests?: number | undefined;
        };
        encryption: {
            enabled?: boolean | undefined;
            key?: string | undefined;
        };
        maxConcurrentUsers?: number | undefined;
        healthCheckInterval?: number | undefined;
        logLevel?: "trace" | "debug" | "info" | "warn" | "error" | "fatal" | undefined;
        syncInterval?: number | undefined;
    }>;
    database: z.ZodObject<{
        url: z.ZodDefault<z.ZodString>;
        poolSize: z.ZodDefault<z.ZodNumber>;
        ssl: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        url: string;
        poolSize: number;
        ssl: boolean;
    }, {
        url?: string | undefined;
        poolSize?: number | undefined;
        ssl?: boolean | undefined;
    }>;
    redis: z.ZodObject<{
        url: z.ZodDefault<z.ZodString>;
        keyPrefix: z.ZodDefault<z.ZodString>;
        connectionTimeout: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        url: string;
        keyPrefix: string;
        connectionTimeout: number;
    }, {
        url?: string | undefined;
        keyPrefix?: string | undefined;
        connectionTimeout?: number | undefined;
    }>;
    webDashboard: z.ZodObject<{
        enabled: z.ZodDefault<z.ZodBoolean>;
        port: z.ZodDefault<z.ZodNumber>;
        host: z.ZodDefault<z.ZodString>;
        corsOrigins: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
        sessionSecret: z.ZodOptional<z.ZodString>;
        discordOAuth: z.ZodOptional<z.ZodObject<{
            clientId: z.ZodOptional<z.ZodString>;
            clientSecret: z.ZodOptional<z.ZodString>;
            callbackUrl: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        }, {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        }>>;
    }, "strip", z.ZodTypeAny, {
        host: string;
        port: number;
        enabled: boolean;
        corsOrigins: string[];
        sessionSecret?: string | undefined;
        discordOAuth?: {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        } | undefined;
    }, {
        host?: string | undefined;
        port?: number | undefined;
        enabled?: boolean | undefined;
        corsOrigins?: string[] | undefined;
        sessionSecret?: string | undefined;
        discordOAuth?: {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        } | undefined;
    }>;
    environment: z.ZodDefault<z.ZodEnum<["development", "staging", "production"]>>;
}, "strip", z.ZodTypeAny, {
    discord: {
        token: string;
        clientId: string;
        guildId: string;
        intents: string[];
    };
    teamspeak: {
        host: string;
        username: string;
        password: string;
        serverId: number;
        nickname: string;
        reconnectInterval: number;
        maxReconnectAttempts: number;
        queryPort: number;
        useTS5: boolean;
        sshPort?: number | undefined;
        ts5WebsocketPort?: number | undefined;
    };
    audio: {
        quality: "low" | "medium" | "high" | "ultra";
        bitrate: number;
        sampleRate: number;
        channels: number;
        frameSize: number;
        vadEnabled: boolean;
        vadThreshold: number;
        noiseSuppressionEnabled: boolean;
        noiseSuppressionLevel: number;
        jitterBufferMs: number;
        adaptiveBitrate: boolean;
        opusApplication: "audio" | "voip" | "restricted-lowdelay";
    };
    chat: {
        syncEnabled: boolean;
        maxMessageLength: number;
        showUserBadges: boolean;
        showTimestamps: boolean;
        embedImages: boolean;
        syncInterval: number;
        embedLinks: boolean;
        threadMapping: boolean;
        mentionMapping: boolean;
        commandPrefix: string;
        ignoredChannels: string[];
    };
    user: {
        linkEnabled: boolean;
        nicknameSync: boolean;
        avatarSync: boolean;
        roleMapping: Record<string, string>;
        permissionSync: boolean;
        presenceSync: boolean;
        banSync: boolean;
        kickSync: boolean;
    };
    bridge: {
        maxConcurrentUsers: number;
        healthCheckInterval: number;
        logLevel: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
        syncInterval: number;
        rateLimit: {
            windowMs: number;
            maxRequests: number;
        };
        encryption: {
            enabled: boolean;
            key?: string | undefined;
        };
    };
    database: {
        url: string;
        poolSize: number;
        ssl: boolean;
    };
    redis: {
        url: string;
        keyPrefix: string;
        connectionTimeout: number;
    };
    webDashboard: {
        host: string;
        port: number;
        enabled: boolean;
        corsOrigins: string[];
        sessionSecret?: string | undefined;
        discordOAuth?: {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        } | undefined;
    };
    environment: "development" | "production" | "staging";
}, {
    discord: {
        token: string;
        clientId: string;
        guildId: string;
        intents?: string[] | undefined;
    };
    teamspeak: {
        host: string;
        username: string;
        password: string;
        serverId?: number | undefined;
        nickname?: string | undefined;
        reconnectInterval?: number | undefined;
        maxReconnectAttempts?: number | undefined;
        queryPort?: number | undefined;
        sshPort?: number | undefined;
        useTS5?: boolean | undefined;
        ts5WebsocketPort?: number | undefined;
    };
    audio: {
        quality?: "low" | "medium" | "high" | "ultra" | undefined;
        bitrate?: number | undefined;
        sampleRate?: number | undefined;
        channels?: number | undefined;
        frameSize?: number | undefined;
        vadEnabled?: boolean | undefined;
        vadThreshold?: number | undefined;
        noiseSuppressionEnabled?: boolean | undefined;
        noiseSuppressionLevel?: number | undefined;
        jitterBufferMs?: number | undefined;
        adaptiveBitrate?: boolean | undefined;
        opusApplication?: "audio" | "voip" | "restricted-lowdelay" | undefined;
    };
    chat: {
        syncEnabled?: boolean | undefined;
        maxMessageLength?: number | undefined;
        showUserBadges?: boolean | undefined;
        showTimestamps?: boolean | undefined;
        embedImages?: boolean | undefined;
        syncInterval?: number | undefined;
        embedLinks?: boolean | undefined;
        threadMapping?: boolean | undefined;
        mentionMapping?: boolean | undefined;
        commandPrefix?: string | undefined;
        ignoredChannels?: string[] | undefined;
    };
    user: {
        linkEnabled?: boolean | undefined;
        nicknameSync?: boolean | undefined;
        avatarSync?: boolean | undefined;
        roleMapping?: Record<string, string> | undefined;
        permissionSync?: boolean | undefined;
        presenceSync?: boolean | undefined;
        banSync?: boolean | undefined;
        kickSync?: boolean | undefined;
    };
    bridge: {
        rateLimit: {
            windowMs?: number | undefined;
            maxRequests?: number | undefined;
        };
        encryption: {
            enabled?: boolean | undefined;
            key?: string | undefined;
        };
        maxConcurrentUsers?: number | undefined;
        healthCheckInterval?: number | undefined;
        logLevel?: "trace" | "debug" | "info" | "warn" | "error" | "fatal" | undefined;
        syncInterval?: number | undefined;
    };
    database: {
        url?: string | undefined;
        poolSize?: number | undefined;
        ssl?: boolean | undefined;
    };
    redis: {
        url?: string | undefined;
        keyPrefix?: string | undefined;
        connectionTimeout?: number | undefined;
    };
    webDashboard: {
        host?: string | undefined;
        port?: number | undefined;
        enabled?: boolean | undefined;
        corsOrigins?: string[] | undefined;
        sessionSecret?: string | undefined;
        discordOAuth?: {
            clientId?: string | undefined;
            clientSecret?: string | undefined;
            callbackUrl?: string | undefined;
        } | undefined;
    };
    environment?: "development" | "production" | "staging" | undefined;
}>;
export type DiscordConfig = z.infer<typeof DiscordConfigSchema>;
export type TeamSpeakConfig = z.infer<typeof TeamSpeakConfigSchema>;
export type AudioConfig = z.infer<typeof AudioConfigSchema>;
export type ChatConfig = z.infer<typeof ChatConfigSchema>;
export type UserConfig = z.infer<typeof UserConfigSchema>;
export type BridgeConfig = z.infer<typeof BridgeConfigSchema>;
export type DatabaseConfig = z.infer<typeof DatabaseConfigSchema>;
export type RedisConfig = z.infer<typeof RedisConfigSchema>;
export type WebDashboardConfig = z.infer<typeof WebDashboardConfigSchema>;
export type Config = z.infer<typeof ConfigSchema>;
//# sourceMappingURL=schema.d.ts.map