/**
 * Web Dashboard Server
 * Fastify-based web dashboard with WebSocket support for real-time metrics
 */

import Fastify from 'fastify';
import { createLogger } from '../shared/utils/logger.js';
import { configManager, getTeamSpeakConfig, getDiscordConfig, getAudioConfig, getChatConfig, getUserConfig, getBridgeConfig, getDatabaseConfig, getRedisConfig, getWebDashboardConfig } from '../shared/config/index.js';
import { bridgeCore } from '../bridge/index.js';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolve } from 'node:path';
import '@fastify/cookie';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logger = createLogger('web:server');

interface WebConfig {
  port: number;
  host: string;
  enabled: boolean;
}

interface AuthSession {
  userId: string;
  discordId: string;
  username: string;
  avatar?: string;
  accessToken: string;
  expiresAt: number;
}

const sessions = new Map<string, AuthSession>();
const wsClients = new Set<WebSocket>();

export async function startWebServer(): Promise<Fastify.FastifyInstance> {
  const config = configManager.get();
  const webConfig: WebConfig = {
    port: config.webDashboard.port,
    host: config.webDashboard.host,
    enabled: config.webDashboard.enabled,
  };

  if (!webConfig.enabled) {
    logger.info({}, 'Web dashboard is disabled');
    return null as any;
  }

  const fastify = Fastify({
    logger: false,
  });

  // Register static file serving
  await fastify.register(import('@fastify/static'), {
    root: path.join(__dirname, 'public'),
    prefix: '/',
  });

  // CORS
  await fastify.register(import('@fastify/cors'), {
    origin: true,
    credentials: true,
  });

  // Session cookie
  await fastify.register(import('@fastify/cookie'), {
    secret: config.webDashboard.sessionSecret ?? 'dev-secret-change-in-production',
    hook: 'onRequest',
  });

  // Health check (unauthenticated, used by Docker/Kubernetes probes)
  fastify.get('/health', async () => ({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));

  // Dashboard entry point
  fastify.get('/', async (request, reply) => reply.redirect('/dashboard'));

  // Discord OAuth2 routes
  fastify.get('/auth/discord', async (request, reply) => {
    const config = configManager.get();
    const oauth = config.webDashboard.discordOAuth;
    const clientId = oauth?.clientId ?? config.discord.clientId;
    const redirectUri = oauth?.callbackUrl
      ?? `${config.webDashboard.host === '0.0.0.0' ? 'http://localhost' : `http://${config.webDashboard.host}`}:${config.webDashboard.port}/auth/discord/callback`;

    if (!oauth?.clientSecret) {
      logger.error({}, 'Discord OAuth is not configured');
      return reply.status(503).type('text/plain').send(
        'Dashboard login is not configured. Set WEB_DASHBOARD_DISCORD_CLIENT_ID and WEB_DASHBOARD_DISCORD_CLIENT_SECRET.',
      );
    }

    const authUrl = new URL('https://discord.com/oauth2/authorize');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'identify guilds');
    authUrl.searchParams.set('state', generateState());

    reply.redirect(authUrl.toString());
  });

  fastify.get('/auth/discord/callback', async (request, reply) => {
    const { code, state, error } = request.query as { code?: string; state?: string; error?: string };

    if (error) {
      logger.error({ error }, 'Discord OAuth error');
      return reply.redirect('/?error=oauth_failed');
    }

    if (!code) {
      return reply.redirect('/?error=no_code');
    }

    try {
      const config = configManager.get();
      const oauth = config.webDashboard.discordOAuth;
      const clientId = oauth?.clientId ?? config.discord.clientId;
      const redirectUri = oauth?.callbackUrl
        ?? `${config.webDashboard.host === '0.0.0.0' ? 'http://localhost' : `http://${config.webDashboard.host}`}:${config.webDashboard.port}/auth/discord/callback`;

      if (!oauth?.clientSecret) {
        throw new Error('Discord OAuth is not configured');
      }

      // Exchange code for token
      const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: oauth.clientSecret,
          grant_type: 'authorization_code',
          code: code as string,
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error('Failed to exchange code for token');
      }

      const tokenData = await tokenResponse.json() as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
        token_type: string;
        scope: string;
      };

      // Get user info
      const userResponse = await fetch('https://discord.com/api/users/@me', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      });

      if (!userResponse.ok) {
        throw new Error('Failed to fetch user info');
      }

      const userData = await userResponse.json() as {
        id: string;
        username: string;
        avatar?: string;
        discriminator: string;
        global_name?: string;
      };

      // Create session
      const sessionId = generateSessionId();
      const session: AuthSession = {
        userId: generateSessionId(),
        discordId: userData.id,
        username: userData.global_name || userData.username,
        avatar: userData.avatar,
        accessToken: tokenData.access_token,
        expiresAt: Date.now() + tokenData.expires_in * 1000,
      };

      sessions.set(sessionId, session);

      // Set cookie
      reply.setCookie('session_id', sessionId, {
        httpOnly: true,
        secure: request.protocol === 'https',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: '/',
      });

      reply.redirect('/dashboard');
    } catch (error) {
      logger.error({ error }, 'OAuth callback error');
      reply.redirect('/?error=oauth_failed');
    }
  });

  // Logout
  fastify.get('/auth/logout', async (request, reply) => {
    const sessionId = request.cookies['session_id'];
    if (sessionId) {
      sessions.delete(sessionId);
    }
    reply.clearCookie('session_id', { path: '/' });
    reply.redirect('/');
  });

  // Auth middleware
  const authenticate = async (request: Fastify.FastifyRequest, reply: Fastify.FastifyReply) => {
    const sessionId = request.cookies['session_id'];
    if (!sessionId) {
      return reply.redirect('/auth/discord');
    }

    const session = sessions.get(sessionId);
    if (!session || session.expiresAt < Date.now()) {
      sessions.delete(sessionId);
      return reply.redirect('/auth/discord');
    }

    (request as any).session = session;
  };

  // Protected routes
  fastify.get('/dashboard', { preHandler: authenticate }, async (request, reply) => {
    return reply.sendFile('dashboard.html');
  });

  // SPA fallback for client-side routes (e.g. /dashboard/settings)
  fastify.get('/dashboard/*', { preHandler: authenticate }, async (request, reply) => {
    return reply.sendFile('dashboard.html');
  });

  fastify.get('/api/user', { preHandler: authenticate }, async (request, reply) => {
    const session = (request as any).session as AuthSession;
    return {
      id: session.discordId,
      username: session.username,
      avatar: session.avatar ? `https://cdn.discordapp.com/avatars/${session.discordId}/${session.avatar}.png` : null,
    };
  });

  // Bridge status API
  fastify.get('/api/bridge/status', { preHandler: authenticate }, async (request, reply) => {
    const state = bridgeCore.getState();
    return {
      state,
      tsConnected: bridgeCore.getState() === 'connected',
      tsUsers: bridgeCore.getTSClients().length,
      dcUsers: bridgeCore.getDiscordVoiceUsers().length,
      channels: bridgeCore.getChannelMappings().length,
      users: bridgeCore.getUserLinks().length,
    };
  });

  // Bridge metrics API
  fastify.get('/api/bridge/metrics', { preHandler: authenticate }, async (request, reply) => {
    // Return real-time metrics
    return {
      timestamp: Date.now(),
      tsConnectedUsers: bridgeCore.getTSClients().length,
      dcConnectedUsers: bridgeCore.getDiscordVoiceUsers().length,
      audioLatency: 0, // TODO: implement
      messagesRelayed: 0, // TODO: implement
    };
  });

  // Channel mappings API
  fastify.get('/api/channels', { preHandler: authenticate }, async (request, reply) => {
    return bridgeCore.getChannelMappings();
  });

  fastify.post('/api/channels', { preHandler: authenticate }, async (request, reply) => {
    const { tsChannelId, discordChannelId, discordChannelIds, type, syncMessages, syncUsers, syncPermissions, threadNamePrefix } = request.body as {
      tsChannelId: string;
      discordChannelId?: string;
      discordChannelIds?: string[];
      type: 'voice' | 'text' | 'both';
      syncMessages?: boolean;
      syncUsers?: boolean;
      syncPermissions?: boolean;
      threadNamePrefix?: string;
    };

    // Support both single discordChannelId and multiple discordChannelIds
    const discordIds = discordChannelIds ?? (discordChannelId ? [discordChannelId] : []);
    if (discordIds.length === 0) {
      return reply.status(400).send({ success: false, error: 'At least one Discord channel ID is required' });
    }

    // Create channel mapping via bridge core
    const mapping = {
      id: `channel-${tsChannelId}-${Date.now()}`,
      tsChannelId,
      discordChannelIds: discordIds,
      type,
      syncMessages: syncMessages ?? true,
      syncUsers: syncUsers ?? true,
      syncPermissions: syncPermissions ?? false,
      threadNamePrefix: threadNamePrefix ?? '',
      createdAt: new Date(),
      updatedAt: new Date(),
      active: true,
    };

    // Emit event for bridge core to handle (uses thread:mapping:create for compatibility)
    bridgeCore.emit('thread:mapping:create', {
      tsChannelId: mapping.tsChannelId,
      discordChannelId: mapping.discordChannelIds.join(','),
      type: mapping.type,
      threadNamePrefix: mapping.threadNamePrefix ?? '',
    });

    return { success: true, mapping };
  });

  fastify.delete('/api/channels/:tsChannelId', { preHandler: authenticate }, async (request, reply) => {
    const { tsChannelId } = request.params as { tsChannelId: string };
    bridgeCore.emit('channel:mapping:remove', { tsChannelId });
    return { success: true };
  });

  // User links API
  fastify.get('/api/users', { preHandler: authenticate }, async (request, reply) => {
    return bridgeCore.getUserLinks();
  });

  fastify.post('/api/users/link', { preHandler: authenticate }, async (request, reply) => {
    const { tsUniqueId, discordId, tsNickname, discordUsername, tsDatabaseId } = request.body as {
      tsUniqueId: string;
      discordId: string;
      tsNickname: string;
      discordUsername: string;
      tsDatabaseId?: string;
    };

    try {
      const link = await bridgeCore.createUserLink({
        tsUniqueId,
        discordId,
        tsNickname,
        discordUsername,
        tsDatabaseId: tsDatabaseId ?? '',
        metadata: {},
      });
      return { success: true, link };
    } catch (error) {
      return reply.status(500).send({ success: false, error: String(error) });
    }
  });

  fastify.delete('/api/users/:linkId', { preHandler: authenticate }, async (request, reply) => {
    const { linkId } = request.params as { linkId: string };
    const success = await bridgeCore.deleteUserLink(linkId);
    return { success };
  });

  // Role mappings API
  fastify.get('/api/roles', { preHandler: authenticate }, async (request, reply) => {
    return bridgeCore.getRoleMappings();
  });

  fastify.post('/api/roles', { preHandler: authenticate }, async (request, reply) => {
    const { discordRoleId, tsGroupName, discordRoleName, tsServerGroupId, syncEnabled, description } = request.body as {
      discordRoleId: string;
      tsGroupName: string;
      discordRoleName?: string;
      tsServerGroupId?: string;
      syncEnabled?: boolean;
      description?: string;
    };

    try {
      const mapping = await bridgeCore.createRoleMapping({
        discordRoleId,
        tsGroupName,
        discordRoleName: discordRoleName ?? '',
        tsServerGroupId: tsServerGroupId ?? '',
        syncEnabled: syncEnabled ?? true,
      });
      return { success: true, mapping };
    } catch (error) {
      return reply.status(500).send({ success: false, error: String(error) });
    }
  });

  fastify.delete('/api/roles/:mappingId', { preHandler: authenticate }, async (request, reply) => {
    const { mappingId } = request.params as { mappingId: string };
    const success = await bridgeCore.deleteRoleMapping(mappingId);
    return { success };
  });

  // Audit logs API
  fastify.get('/api/audit', { preHandler: authenticate }, async (request, reply) => {
    // Return audit logs from bridge core (if implemented) or empty array
    // TODO: Implement persistent audit log storage
    return [];
  });

  // Config management API
  fastify.get('/api/config', { preHandler: authenticate }, async (request, reply) => {
    const config = configManager.get();
    const tsConfig = getTeamSpeakConfig(config);
    const discordConfig = getDiscordConfig(config);
    const audioConfig = getAudioConfig(config);
    const chatConfig = getChatConfig(config);
    const userConfig = getUserConfig(config);
    const bridgeConfig = getBridgeConfig(config);
    const dbConfig = getDatabaseConfig(config);
    const redisConfig = getRedisConfig(config);
    const webConfig = getWebDashboardConfig(config);
    const envConfig = config.environment;

    // Return sanitized config (without sensitive values)
    return {
      discord: {
        clientId: discordConfig.clientId,
        guildId: discordConfig.guildId,
        intents: discordConfig.intents,
      },
      teamspeak: {
        host: tsConfig.host,
        queryPort: tsConfig.queryPort,
        username: tsConfig.username,
        serverId: tsConfig.serverId,
        nickname: tsConfig.nickname,
        useTS5: tsConfig.useTS5,
        ts5WebsocketPort: tsConfig.ts5WebsocketPort,
        reconnectInterval: tsConfig.reconnectInterval,
        maxReconnectAttempts: tsConfig.maxReconnectAttempts,
      },
      audio: audioConfig,
      chat: chatConfig,
      user: userConfig,
      bridge: bridgeConfig,
      database: {
        url: dbConfig.url,
        poolSize: dbConfig.poolSize,
        ssl: dbConfig.ssl,
      },
      redis: {
        url: redisConfig.url,
        keyPrefix: redisConfig.keyPrefix,
        connectionTimeout: redisConfig.connectionTimeout,
      },
      webDashboard: {
        enabled: webConfig.enabled,
        port: webConfig.port,
        host: webConfig.host,
        corsOrigins: webConfig.corsOrigins,
      },
      environment: envConfig,
    };
  });

  fastify.post('/api/config', { preHandler: authenticate }, async (request, reply) => {
    const updates = request.body as Record<string, unknown>;
    const config = configManager.get();

    // Helper to update nested object
    const updateNested = (target: Record<string, unknown>, path: string, value: unknown) => {
      const keys = path.split('.');
      let current: Record<string, unknown> = target;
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
    };

    // Update config object
    for (const [path, value] of Object.entries(updates)) {
      updateNested(config as any, path, value);
    }

    // Validate updated config
    const { ConfigSchema } = await import('../shared/config/schema.js');
    const result = ConfigSchema.safeParse(config);
    if (!result.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('\n'),
      });
    }

    // Save to .env file
    try {
      configManager.saveToEnv();
      return { success: true, message: 'Configuration saved. Some changes require a restart to take effect.' };
    } catch (error) {
      logger.error({ error }, 'Failed to save config');
      return reply.status(500).send({ success: false, error: 'Failed to save configuration' });
    }
  });

  fastify.get('/api/config/schema', { preHandler: authenticate }, async (request, reply) => {
    // Return schema for UI form generation
    const { ConfigSchema } = await import('../shared/config/schema.js');
    const getFields = (schema: any, prefix = ''): Record<string, any> => {
      const fields: Record<string, any> = {};
      const shape = schema._def?.shape || schema.shape || {};
      for (const [key, value] of Object.entries(shape) as [string, any][]) {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const def = value._def;
        if (def?.typeName === 'ZodObject') {
          Object.assign(fields, getFields(value, fullPath));
        } else {
          fields[fullPath] = {
            type: def?.typeName || 'unknown',
            required: !def?.isOptional?.(),
            default: def?.defaultValue?.(),
            description: def?.description,
          };
        }
      }
      return fields;
    };

    const fields = getFields(ConfigSchema);
    return { fields };
  });

  // WebSocket for real-time updates
  // Will be set up after server starts

  // Start server
  try {
    await fastify.listen({ port: webConfig.port, host: webConfig.host });
    logger.info({ port: webConfig.port, host: webConfig.host }, `Web dashboard started on http://${webConfig.host}:${webConfig.port}`);

    // Set up WebSocket server for real-time updates
    setupWebSocket(fastify.server);

    return fastify;
  } catch (error) {
    logger.error({ err: error }, 'Failed to start web server');
    throw error;
  }
}

function setupWebSocket(httpServer: any): void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: WebSocket, request: any) => {
    logger.debug({}, 'WebSocket client connected');
    wsClients.add(ws);

    ws.on('close', () => {
      wsClients.delete(ws);
      logger.debug({}, 'WebSocket client disconnected');
    });

    ws.on('error', (error) => {
      logger.error({ error }, 'WebSocket error');
      wsClients.delete(ws);
    });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        handleWebSocketMessage(ws, message);
      } catch (error) {
        logger.error({ error }, 'WebSocket message parse error');
      }
    });

    // Send initial state
    ws.send(JSON.stringify({
      type: 'state',
      payload: {
        state: bridgeCore.getState(),
        tsUsers: bridgeCore.getTSClients().length,
        dcUsers: bridgeCore.getDiscordVoiceUsers().length,
        channels: bridgeCore.getChannelMappings().length,
        users: bridgeCore.getUserLinks().length,
        timestamp: Date.now(),
      },
    }));
  });

  // Bridge core event listeners for real-time updates
  bridgeCore.on('bridge.ready', () => broadcastUpdate({ type: 'state', payload: { state: 'connected' } }));
  bridgeCore.on('bridge.stopped', () => broadcastUpdate({ type: 'state', payload: { state: 'disconnected' } }));
  bridgeCore.on('state.change', (data) => broadcastUpdate({ type: 'state', payload: { state: data.to } }));
  bridgeCore.on('ts:client:connect', (event) => broadcastUpdate({ type: 'ts:client:connect', payload: event.payload }));
  bridgeCore.on('ts:client:disconnect', (event) => broadcastUpdate({ type: 'ts:client:disconnect', payload: event.payload }));
  bridgeCore.on('ts:client:move', (event) => broadcastUpdate({ type: 'ts:client:move', payload: event.payload }));
  bridgeCore.on('ts:client:talk', (event) => broadcastUpdate({ type: 'ts:client:talk', payload: event.payload }));
  bridgeCore.on('ts:chat:message', (event) => broadcastUpdate({ type: 'ts:chat:message', payload: event.payload }));
  bridgeCore.on('discord:messageCreate', (event) => broadcastUpdate({ type: 'discord:messageCreate', payload: event.payload }));
  bridgeCore.on('discord:voiceStateUpdate', (event) => broadcastUpdate({ type: 'discord:voiceStateUpdate', payload: event.payload }));
  bridgeCore.on('user:linked', (link) => broadcastUpdate({ type: 'user:linked', payload: link }));
  bridgeCore.on('user:unlinked', (linkId) => broadcastUpdate({ type: 'user:unlinked', payload: { linkId } }));
  bridgeCore.on('role:mapped', (mapping) => broadcastUpdate({ type: 'role:mapped', payload: mapping }));
  bridgeCore.on('role:unmapped', (mappingId) => broadcastUpdate({ type: 'role:unmapped', payload: { mappingId } }));
  bridgeCore.on('channel:mapping:create', (mapping) => broadcastUpdate({ type: 'channel:mapping:create', payload: mapping }));
  bridgeCore.on('channel:mapping:remove', (data) => broadcastUpdate({ type: 'channel:mapping:remove', payload: data }));
  bridgeCore.on('bridge.error', (error) => broadcastUpdate({ type: 'error', payload: { message: String(error) } }));

  // Broadcast function for real-time updates
  (global as any).broadcastWebSocket = (message: any) => {
    const data = JSON.stringify(message);
    wsClients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  };
}

function handleWebSocketMessage(ws: any, message: any): void {
  // Handle incoming WebSocket messages from dashboard
  switch (message.type) {
    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      break;
    case 'subscribe':
      // Handle subscription to specific event types
      if (message.events && Array.isArray(message.events)) {
        (ws as any).subscriptions = message.events;
      }
      break;
    case 'request_state':
      ws.send(JSON.stringify({
        type: 'state',
        payload: {
          state: bridgeCore.getState(),
          tsUsers: bridgeCore.getTSClients().length,
          dcUsers: bridgeCore.getDiscordVoiceUsers().length,
          channels: bridgeCore.getChannelMappings().length,
          users: bridgeCore.getUserLinks().length,
          timestamp: Date.now(),
        },
      }));
      break;
  }
}

function generateState(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

function generateSessionId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

export function broadcastUpdate(message: any): void {
  const data = JSON.stringify(message);
  wsClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

export function getSessionCount(): number {
  return sessions.size;
}

export function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [sessionId, session] of sessions.entries()) {
    if (session.expiresAt < Date.now()) {
      sessions.delete(sessionId);
    }
  }
}

// Run cleanup every hour
setInterval(cleanupExpiredSessions, 60 * 60 * 1000);