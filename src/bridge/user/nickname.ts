/**
 * Nickname Sync Manager
 * Handles bidirectional nickname synchronization between TeamSpeak and Discord
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { UserLink, TSClient } from '../../shared/types/index.js';
import type { Config } from '../../config/schema.js';

const logger = createLogger('bridge:user:nickname');

export interface NicknameSyncManagerEvents {
  'nickname:synced': [string, string];
}

export class NicknameSyncManager extends EventEmitter<NicknameSyncManagerEvents> {
  private config: Config;

  constructor(config: Config) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing Nickname Sync Manager...');
    logger.info('Nickname Sync Manager initialized');
  }

  /**
   * Sync nickname for a linked user
   */
  async syncNickname(link: UserLink, platform: 'teamspeak' | 'discord', newName: string): Promise<void> {
    const sanitizedName = this.sanitizeNickname(newName);

    if (platform === 'teamspeak') {
      // Update Discord nickname
      await this.updateDiscordNickname(link.discordId, sanitizedName);
      this.emit('nickname:synced', 'discord', sanitizedName);
    } else {
      // Update TeamSpeak nickname
      await this.updateTSNickname(link.tsUniqueId, sanitizedName);
      this.emit('nickname:synced', 'teamspeak', sanitizedName);
    }

    logger.info({
      platform,
      tsUniqueId: link.tsUniqueId,
      discordId: link.discordId,
      newName: sanitizedName,
    }, 'Nickname synced');
  }

  /**
   * Update Discord nickname (display name)
   */
  private async updateDiscordNickname(discordId: string, nickname: string): Promise<void> {
    try {
      // This would require access to Discord client
      // const guild = discordClient.guilds.cache.get(config.discord.guildId);
      // const member = await guild.members.fetch(discordId);
      // await member.setNickname(nickname);

      logger.debug({ discordId: '***', nickname }, 'Discord nickname updated (stub)');
    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to update Discord nickname');
      throw new BridgeError(`Failed to update Discord nickname: ${error}`, 'NICKNAME_SYNC_FAILED', 500);
    }
  }

  /**
   * Update TeamSpeak nickname
   */
  private async updateTSNickname(tsUniqueId: string, nickname: string): Promise<void> {
    try {
      // This would require access to TeamSpeak client
      // await tsClient.updateClientNickname(tsUniqueId, nickname);

      logger.debug({ tsUniqueId: '***', nickname }, 'TeamSpeak nickname updated (stub)');
    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to update TeamSpeak nickname');
      throw new BridgeError(`Failed to update TeamSpeak nickname: ${error}`, 'NICKNAME_SYNC_FAILED', 500);
    }
  }

  /**
   * Sanitize nickname for platform-specific constraints
   */
  private sanitizeNickname(name: string): string {
    // TeamSpeak: max 30 chars, no special chars
    // Discord: max 32 chars
    let sanitized = name.trim();

    // Remove potentially problematic characters
    sanitized = sanitized
      .replace(/[@#:]/g, '') // Discord mentions, TS commands
      .replace(/[<>]/g, '') // HTML
      .substring(0, 30); // TS max length

    return sanitized || 'User';
  }

  /**
   * Handle nickname change from TeamSpeak
   */
  async handleTSNicknameChange(tsUniqueId: string, newNickname: string, tsClient: any): Promise<void> {
    const link = this.findLinkByTS(tsUniqueId);
    if (!link) return;

    await this.syncNickname(link, 'teamspeak', newNickname);
  }

  /**
   * Handle nickname change from Discord
   */
  async handleDiscordNicknameChange(discordId: string, newNickname: string, discordClient: any): Promise<void> {
    const link = this.findLinkByDiscord(discordId);
    if (!link) return;

    await this.syncNickname(link, 'discord', newNickname);
  }

  private findLinkByTS(tsUniqueId: string): UserLink | undefined {
    // This would be provided by the UserLinkManager
    // Returning minimal UserLink for type compatibility
    return undefined;
  }

  private findLinkByDiscord(discordId: string): UserLink | undefined {
    // This would be provided by the UserLinkManager
    return undefined;
  }
}

export function createNicknameSyncManager(config: Config): NicknameSyncManager {
  return new NicknameSyncManager(config);
}