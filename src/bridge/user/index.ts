/**
 * User & Permission Management Module
 * Handles identity linking, role mapping, permission sync, nickname/avatar/presence sync, and cross-platform moderation
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type {
  UserLink,
  RoleMapping,
  TSClient,
  DiscordVoiceState,
  ChannelMapping,
} from '../../shared/types/index.js';
import type { Config } from '../../config/schema.js';
import { UserLinkManager } from './link.js';
import { RoleMappingManager } from './role-mapping.js';
import { PermissionSyncManager } from './permission.js';
import { NicknameSyncManager } from './nickname.js';
import { AvatarSyncManager } from './avatar.js';
import { PresenceSyncManager } from './presence.js';
import { ModerationSyncManager } from './moderation.js';

const logger = createLogger('bridge:user');

export interface UserManagerEvents {
  'user:linked': [UserLink];
  'user:unlinked': [string]; // linkId
  'role:mapped': [RoleMapping];
  'role:unmapped': [string]; // mappingId
  'permission:synced': [string]; // channelId
  'nickname:synced': [string, string]; // platform, name
  'avatar:synced': [string, string]; // platform, url
  'presence:synced': [string, string]; // platform, status
  'moderation:ban': [string, string, string]; // platform, userId, reason
  'moderation:kick': [string, string, string]; // platform, userId, reason
  'moderation:unban': [string, string]; // platform, userId
}

export class UserManager extends EventEmitter<UserManagerEvents> {
  private config: Config;
  private userLinkManager: UserLinkManager;
  private roleMappingManager: RoleMappingManager;
  private permissionSyncManager: PermissionSyncManager;
  private nicknameSyncManager: NicknameSyncManager;
  private avatarSyncManager: AvatarSyncManager;
  private presenceSyncManager: PresenceSyncManager;
  private moderationSyncManager: ModerationSyncManager;

  constructor(config: Config) {
    super();
    this.config = config;
    this.setMaxListeners(100);

    // Initialize sub-managers
    this.userLinkManager = new UserLinkManager(config);
    this.roleMappingManager = new RoleMappingManager(config);
    this.permissionSyncManager = new PermissionSyncManager(config);
    this.nicknameSyncManager = new NicknameSyncManager(config);
    this.avatarSyncManager = new AvatarSyncManager(config);
    this.presenceSyncManager = new PresenceSyncManager(config);
    this.moderationSyncManager = new ModerationSyncManager(config);

    this.setupEventForwarding();
  }

  private setupEventForwarding(): void {
    // User linking events
    this.userLinkManager.on('user:linked', (link) => this.emit('user:linked', link));
    this.userLinkManager.on('user:unlinked', (linkId) => this.emit('user:unlinked', linkId));

    // Role mapping events
    this.roleMappingManager.on('role:mapped', (mapping) => this.emit('role:mapped', mapping));
    this.roleMappingManager.on('role:unmapped', (mappingId) => this.emit('role:unmapped', mappingId));

    // Permission sync events
    this.permissionSyncManager.on('permission:synced', (channelId) => this.emit('permission:synced', channelId));

    // Nickname sync events
    this.nicknameSyncManager.on('nickname:synced', (platform, name) => this.emit('nickname:synced', platform, name));

    // Avatar sync events
    this.avatarSyncManager.on('avatar:synced', (platform, url) => this.emit('avatar:synced', platform, url));

    // Presence sync events
    this.presenceSyncManager.on('presence:synced', (platform, status) => this.emit('presence:synced', platform, status));

    // Moderation events
    this.moderationSyncManager.on('moderation:ban', (platform, userId, reason) => this.emit('moderation:ban', platform, userId, reason));
    this.moderationSyncManager.on('moderation:kick', (platform, userId, reason) => this.emit('moderation:kick', platform, userId, reason));
    this.moderationSyncManager.on('moderation:unban', (platform, userId) => this.emit('moderation:unban', platform, userId));
  }

  // ========================================================================
  // Public API
  // ========================================================================

  /**
   * Initialize all sub-managers
   */
  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing User Manager...');

    await this.userLinkManager.initialize(tsClient, discordClient);
    await this.roleMappingManager.initialize(tsClient, discordClient);
    await this.permissionSyncManager.initialize(tsClient, discordClient);
    await this.nicknameSyncManager.initialize(tsClient, discordClient);
    await this.avatarSyncManager.initialize(tsClient, discordClient);
    await this.presenceSyncManager.initialize(tsClient, discordClient);
    await this.moderationSyncManager.initialize(tsClient, discordClient);

    logger.info({}, 'User Manager initialized successfully');
  }

  /**
   * Get all user links
   */
  getUserLinks(): UserLink[] {
    return this.userLinkManager.getAllLinks();
  }

  /**
   * Get a specific user link by ID
   */
  getUserLink(linkId: string): UserLink | undefined {
    return this.userLinkManager.getLink(linkId);
  }

  /**
   * Get user link by TeamSpeak unique ID
   */
  getUserLinkByTS(tsUniqueId: string): UserLink | undefined {
    return this.userLinkManager.getLinkByTS(tsUniqueId);
  }

  /**
   * Get user link by Discord ID
   */
  getUserLinkByDiscord(discordId: string): UserLink | undefined {
    return this.userLinkManager.getLinkByDiscord(discordId);
  }

  /**
   * Create a new user link
   */
  async createUserLink(link: Omit<UserLink, 'id' | 'linkedAt' | 'lastSyncedAt' | 'active'>): Promise<UserLink> {
    return this.userLinkManager.createLink(link);
  }

  /**
   * Delete a user link
   */
  async deleteUserLink(linkId: string): Promise<boolean> {
    return this.userLinkManager.deleteLink(linkId);
  }

  /**
   * Get all role mappings
   */
  getRoleMappings(): RoleMapping[] {
    return this.roleMappingManager.getAllMappings();
  }

  /**
   * Create a role mapping
   */
  async createRoleMapping(mapping: Omit<RoleMapping, 'id' | 'createdAt' | 'updatedAt'>): Promise<RoleMapping> {
    return this.roleMappingManager.createMapping(mapping);
  }

  /**
   * Delete a role mapping
   */
  async deleteRoleMapping(mappingId: string): Promise<boolean> {
    return this.roleMappingManager.deleteMapping(mappingId);
  }

  /**
   * Sync permissions for a channel
   */
  async syncChannelPermissions(channelMapping: ChannelMapping): Promise<void> {
    await this.permissionSyncManager.syncChannel(channelMapping);
  }

  /**
   * Sync all channel permissions
   */
  async syncAllChannelPermissions(channelMappings: ChannelMapping[]): Promise<void> {
    await this.permissionSyncManager.syncAllChannels(channelMappings);
  }

  /**
   * Sync nickname for a linked user
   */
  async syncNickname(link: UserLink, platform: 'teamspeak' | 'discord', newName: string): Promise<void> {
    await this.nicknameSyncManager.syncNickname(link, platform, newName);
  }

  /**
   * Sync avatar for a linked user
   */
  async syncAvatar(link: UserLink, platform: 'teamspeak' | 'discord', avatarUrl: string): Promise<void> {
    await this.avatarSyncManager.syncAvatar(link, platform, avatarUrl);
  }

  /**
   * Sync presence for a linked user
   */
  async syncPresence(link: UserLink, platform: 'teamspeak' | 'discord', status: string): Promise<void> {
    await this.presenceSyncManager.syncPresence(link, platform, status);
  }

  /**
   * Ban a user on both platforms
   */
  async banUser(link: UserLink, reason: string, moderatorId: string): Promise<void> {
    await this.moderationSyncManager.banUser(link, reason, moderatorId);
  }

  /**
   * Kick a user on both platforms
   */
  async kickUser(link: UserLink, reason: string, moderatorId: string): Promise<void> {
    await this.moderationSyncManager.kickUser(link, reason, moderatorId);
  }

  /**
   * Unban a user on both platforms
   */
  async unbanUser(link: UserLink, moderatorId: string): Promise<void> {
    await this.moderationSyncManager.unbanUser(link, moderatorId);
  }

  /**
   * Get all sub-managers for direct access
   */
  getSubManagers(): {
    links: UserLinkManager;
    roles: RoleMappingManager;
    permissions: PermissionSyncManager;
    nicknames: NicknameSyncManager;
    avatars: AvatarSyncManager;
    presence: PresenceSyncManager;
    moderation: ModerationSyncManager;
  } {
    return {
      links: this.userLinkManager,
      roles: this.roleMappingManager,
      permissions: this.permissionSyncManager,
      nicknames: this.nicknameSyncManager,
      avatars: this.avatarSyncManager,
      presence: this.presenceSyncManager,
      moderation: this.moderationSyncManager,
    };
  }
}

export function createUserManager(config: Config): UserManager {
  return new UserManager(config);
}