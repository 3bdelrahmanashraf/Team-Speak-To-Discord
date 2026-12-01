/**
 * Avatar Sync Manager
 * Handles avatar synchronization from TeamSpeak to Discord (where possible)
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { UserLink } from '../../shared/types/index.js';
import type { Config } from '../../config/schema.js';

const logger = createLogger('bridge:user:avatar');

export interface AvatarSyncManagerEvents {
  'avatar:synced': [string, string];
}

export class AvatarSyncManager extends EventEmitter<AvatarSyncManagerEvents> {
  private config: Config;

  constructor(config: Config) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing Avatar Sync Manager...');
    logger.info('Avatar Sync Manager initialized');
  }

  /**
   * Sync avatar for a linked user
   * Note: TeamSpeak avatars are typically small and may not be directly usable
   * Discord avatars are more common and higher quality
   * This primarily syncs TS -> Discord where possible
   */
  async syncAvatar(link: UserLink, platform: 'teamspeak' | 'discord', avatarUrl: string): Promise<void> {
    if (platform === 'teamspeak') {
      // Update Discord avatar (if possible - Discord doesn't allow bot to set user avatars)
      // This would typically be done via webhook or by notifying the user
      await this.handleTSAvatar(link, avatarUrl);
      this.emit('avatar:synced', 'discord', avatarUrl);
    } else {
      // Update TeamSpeak avatar (if possible)
      await this.handleDiscordAvatar(link, avatarUrl);
      this.emit('avatar:synced', 'teamspeak', avatarUrl);
    }

    logger.info({
      platform,
      tsUniqueId: link.tsUniqueId,
      discordId: link.discordId,
      avatarUrl,
    }, 'Avatar sync attempted');
  }

  /**
   * Handle TeamSpeak avatar update
   * TeamSpeak avatars can be retrieved via file transfer
   */
  private async handleTSAvatar(link: UserLink, avatarUrl: string): Promise<void> {
    try {
      // Discord doesn't allow bots to set user avatars directly
      // Options:
      // 1. Use a webhook to send the avatar as an embed
      // 2. Store in a database and provide via web dashboard
      // 3. Notify user to update their avatar manually

      logger.debug({ tsUniqueId: link.tsUniqueId, avatarUrl }, 'TS avatar received');

      // Could send notification to Discord channel
      // await this.sendAvatarNotification(link.discordId, avatarUrl);

    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to handle TS avatar');
    }
  }

  /**
   * Handle Discord avatar update
   */
  private async handleDiscordAvatar(link: UserLink, avatarUrl: string): Promise<void> {
    try {
      // TeamSpeak doesn't have a standard way to set avatars via query
      // Avatars are typically set via the TS client UI

      logger.debug({ discordId: link.discordId, avatarUrl }, 'Discord avatar received');

    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to handle Discord avatar');
    }
  }

  /**
   * Get avatar URL for a linked user
   */
  async getAvatarUrl(link: UserLink, platform: 'teamspeak' | 'discord'): Promise<string | undefined> {
    if (platform === 'discord') {
      // Discord avatar URL format
      // https://cdn.discordapp.com/avatars/{user_id}/{avatar_hash}.{png|webp}
      return undefined; // Would need Discord client
    } else {
      // TeamSpeak avatar - typically small, retrieved via file transfer
      return undefined; // Would need TS client
    }
  }
}

export function createAvatarSyncManager(config: Config): AvatarSyncManager {
  return new AvatarSyncManager(config);
}