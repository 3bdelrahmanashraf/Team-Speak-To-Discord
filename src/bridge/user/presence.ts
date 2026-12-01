/**
 * Presence Sync Manager
 * Handles online/away/dnd status synchronization between TeamSpeak and Discord
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { UserLink, BridgeConfig, TSClient, DiscordVoiceState } from '../../shared/types/index.js';

const logger = createLogger('bridge:user:presence');

export interface PresenceSyncManagerEvents {
  'presence:synced': [string, string];
}

export interface PresenceStatus {
  platform: 'teamspeak' | 'discord';
  status: 'online' | 'away' | 'dnd' | 'offline';
  timestamp: Date;
}

export class PresenceSyncManager extends EventEmitter<PresenceSyncManagerEvents> {
  private config: BridgeConfig;
  private presenceCache: Map<string, PresenceStatus> = new Map();

  constructor(config: BridgeConfig) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing Presence Sync Manager...');
    logger.info('Presence Sync Manager initialized');
  }

  /**
   * Sync presence for a linked user
   */
  async syncPresence(link: UserLink, platform: 'teamspeak' | 'discord', status: string): Promise<void> {
    const normalizedStatus = this.normalizeStatus(status);
    const presence: PresenceStatus = {
      platform,
      status: normalizedStatus,
      timestamp: new Date(),
    };

    const cacheKey = `${platform}:${platform === 'teamspeak' ? link.tsUniqueId : link.discordId}`;
    this.presenceCache.set(cacheKey, presence);

    // Sync to other platform
    if (platform === 'teamspeak') {
      await this.updateDiscordPresence(link, normalizedStatus);
    } else {
      await this.updateTSPresence(link, normalizedStatus);
    }

    this.emit('presence:synced', platform, normalizedStatus);

    logger.debug({
      platform,
      status: normalizedStatus,
      tsUniqueId: link.tsUniqueId,
      discordId: link.discordId,
    }, 'Presence synced');
  }

  /**
   * Update Discord custom status / presence
   */
  private async updateDiscordPresence(link: UserLink, status: 'online' | 'away' | 'dnd' | 'offline'): Promise<void> {
    try {
      // Discord doesn't allow bots to set other users' presence
      // Options:
      // 1. Update bot's own presence to reflect TS user status
      // 2. Send a message to a status channel
      // 3. Use a webhook to update a status message
      // 4. Use Discord Rich Presence (requires user OAuth)

      logger.debug({
        discordId: link.discordId,
        status,
      }, 'Discord presence update requested (stub)');

      // Example: Update a status channel
      // const channel = discordClient.channels.cache.get(config.statusChannelId);
      // if (channel) {
      //   await channel.send(`🟢 ${link.tsNickname} is now ${status} on TeamSpeak`);
      // }

    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to update Discord presence');
    }
  }

  /**
   * Update TeamSpeak presence
   * Note: TS doesn't have a traditional "presence" like Discord
   * But we can set away message or use client flags
   */
  private async updateTSPresence(link: UserLink, status: 'online' | 'away' | 'dnd' | 'offline'): Promise<void> {
    try {
      // TeamSpeak doesn't have native presence states like Discord
      // But we can:
      // 1. Set away message for 'away' status
      // 2. Use client flags for 'dnd' (if supported)
      // 3. Update client description

      logger.debug({
        tsUniqueId: link.tsUniqueId,
        status,
      }, 'TS presence update requested (stub)');

      // Example:
      // if (status === 'away') {
      //   await tsClient.setAwayMessage(link.tsUniqueId, 'Away via Discord');
      // } else if (status === 'online') {
      //   await tsClient.setAwayMessage(link.tsUniqueId, '');
      // }

    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to update TS presence');
    }
  }

  /**
   * Handle TeamSpeak presence change
   */
  async handleTSPresenceChange(tsUniqueId: string, newStatus: string, tsClient: any): Promise<void> {
    const link = this.findLinkByTS(tsUniqueId);
    if (!link) return;

    await this.syncPresence(link, 'teamspeak', newStatus);
  }

  /**
   * Handle Discord presence change
   */
  async handleDiscordPresenceChange(discordId: string, newStatus: string, discordClient: any): Promise<void> {
    const link = this.findLinkByDiscord(discordId);
    if (!link) return;

    await this.syncPresence(link, 'discord', newStatus);
  }

  /**
   * Get current presence for a user
   */
  getPresence(link: UserLink, platform: 'teamspeak' | 'discord'): PresenceStatus | undefined {
    const cacheKey = `${platform}:${platform === 'teamspeak' ? link.tsUniqueId : link.discordId}`;
    return this.presenceCache.get(cacheKey);
  }

  /**
   * Get all cached presences
   */
  getAllPresences(): PresenceStatus[] {
    return Array.from(this.presenceCache.values());
  }

  private findLinkByTS(tsUniqueId: string): { tsUniqueId: string; discordId: string } | undefined {
    return undefined;
  }

  private findLinkByDiscord(discordId: string): { tsUniqueId: string; discordId: string } | undefined {
    return undefined;
  }

  /**
   * Normalize platform-specific status to standard format
   */
  private normalizeStatus(status: string): 'online' | 'away' | 'dnd' | 'offline' {
    const normalized = status.toLowerCase();

    if (['online', 'idle', 'dnd', 'do_not_disturb', 'invisible', 'offline'].includes(normalized)) {
      if (normalized === 'idle') return 'away';
      if (normalized === 'dnd' || normalized === 'do_not_disturb') return 'dnd';
      if (normalized === 'invisible') return 'offline';
      return normalized as 'online' | 'away' | 'dnd' | 'offline';
    }

    // TeamSpeak specific
    if (normalized.includes('away')) return 'away';
    if (normalized.includes('busy') || normalized === 'dnd') return 'dnd';
    if (normalized === 'offline') return 'offline';

    return 'online';
  }
}

export function createPresenceSyncManager(config: BridgeConfig): PresenceSyncManager {
  return new PresenceSyncManager(config);
}