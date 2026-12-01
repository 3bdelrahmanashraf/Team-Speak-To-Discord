/**
 * User Link Manager
 * Handles identity linking between TeamSpeak unique IDs and Discord IDs
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { UserLink, TSClient, DiscordVoiceState } from '../../shared/types/index.js';
import type { Config } from '../../config/schema.js';

const logger = createLogger('bridge:user:link');

export interface LinkManagerEvents {
  'user:linked': [UserLink];
  'user:unlinked': [string];
}

export class UserLinkManager extends EventEmitter<LinkManagerEvents> {
  private config: Config;
  private links: Map<string, UserLink> = new Map();
  private tsToLink: Map<string, string> = new Map(); // tsUniqueId -> linkId
  private discordToLink: Map<string, string> = new Map(); // discordId -> linkId

  constructor(config: Config) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing User Link Manager...');
    // Load persisted links from database (TODO)
    logger.info('User Link Manager initialized');
  }

  getAllLinks(): UserLink[] {
    return Array.from(this.links.values()).filter(l => l.active);
  }

  getLink(linkId: string): UserLink | undefined {
    return this.links.get(linkId);
  }

  getLinkByTS(tsUniqueId: string): UserLink | undefined {
    const linkId = this.tsToLink.get(tsUniqueId);
    return linkId ? this.links.get(linkId) : undefined;
  }

  getLinkByDiscord(discordId: string): UserLink | undefined {
    const linkId = this.discordToLink.get(discordId);
    return linkId ? this.links.get(linkId) : undefined;
  }

  async createLink(data: Omit<UserLink, 'id' | 'linkedAt' | 'lastSyncedAt' | 'active'>): Promise<UserLink> {
    // Check if already linked
    if (this.tsToLink.has(data.tsUniqueId)) {
      throw new BridgeError(`TeamSpeak ID ${data.tsUniqueId} already linked`, 'ALREADY_LINKED', 409);
    }
    if (this.discordToLink.has(data.discordId)) {
      throw new BridgeError(`Discord ID ${data.discordId} already linked`, 'ALREADY_LINKED', 409);
    }

    const now = new Date();
    const link: UserLink = {
      ...data,
      id: this.generateLinkId(),
      linkedAt: now,
      lastSyncedAt: now,
      active: true,
    };

    this.links.set(link.id, link);
    this.tsToLink.set(link.tsUniqueId, link.id);
    this.discordToLink.set(link.discordId, link.id);

    logger.info({
      linkId: link.id,
      tsUniqueId: link.tsUniqueId,
      discordId: link.discordId,
      tsNickname: link.tsNickname,
      discordUsername: link.discordUsername,
    }, 'User linked');

    this.emit('user:linked', link);
    return link;
  }

  async deleteLink(linkId: string): Promise<boolean> {
    const link = this.links.get(linkId);
    if (!link) {
      return false;
    }

    this.links.delete(linkId);
    this.tsToLink.delete(link.tsUniqueId);
    this.discordToLink.delete(link.discordId);

    logger.info({ linkId, tsUniqueId: link.tsUniqueId, discordId: link.discordId }, 'User unlinked');

    this.emit('user:unlinked', linkId);
    return true;
  }

  async updateLink(linkId: string, data: Partial<Omit<UserLink, 'id' | 'linkedAt' | 'tsUniqueId' | 'discordId'>>): Promise<UserLink | undefined> {
    const link = this.links.get(linkId);
    if (!link) {
      return undefined;
    }

    const updatedLink = { ...link, ...data, lastSyncedAt: new Date() };
    this.links.set(linkId, updatedLink);

    logger.debug({ linkId }, 'User link updated');
    return updatedLink;
  }

  async updateLastSynced(linkId: string): Promise<void> {
    const link = this.links.get(linkId);
    if (link) {
      link.lastSyncedAt = new Date();
    }
  }

  private generateLinkId(): string {
    return `link-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

export function createLinkManager(config: Config): UserLinkManager {
  return new UserLinkManager(config);
}