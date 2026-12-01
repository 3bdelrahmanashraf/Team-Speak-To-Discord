/**
 * Role Mapping Manager
 * Handles mapping between TeamSpeak server groups and Discord roles
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { RoleMapping, TSClient, DiscordVoiceState } from '../../shared/types/index.js';
import type { Config } from '../../config/schema.js';

const logger = createLogger('bridge:user:role-mapping');

export interface RoleMappingManagerEvents {
  'role:mapped': [RoleMapping];
  'role:unmapped': [string];
}

export class RoleMappingManager extends EventEmitter<RoleMappingManagerEvents> {
  private config: Config;
  private mappings: Map<string, RoleMapping> = new Map();
  private tsGroupToMapping: Map<string, string> = new Map(); // tsServerGroupId -> mappingId
  private discordRoleToMapping: Map<string, string> = new Map(); // discordRoleId -> mappingId

  constructor(config: Config) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  async initialize(tsClient: any, discordClient: any): Promise<void> {
    logger.info({}, 'Initializing Role Mapping Manager...');
    // Load persisted mappings from database (TODO)
    logger.info('Role Mapping Manager initialized');
  }

  getAllMappings(): RoleMapping[] {
    return Array.from(this.mappings.values());
  }

  getMapping(mappingId: string): RoleMapping | undefined {
    return this.mappings.get(mappingId);
  }

  getMappingByTSGroup(tsServerGroupId: string): RoleMapping | undefined {
    const mappingId = this.tsGroupToMapping.get(tsServerGroupId);
    return mappingId ? this.mappings.get(mappingId) : undefined;
  }

  getMappingByDiscordRole(discordRoleId: string): RoleMapping | undefined {
    const mappingId = this.discordRoleToMapping.get(discordRoleId);
    return mappingId ? this.mappings.get(mappingId) : undefined;
  }

  async createMapping(data: Omit<RoleMapping, 'id' | 'createdAt' | 'updatedAt'>): Promise<RoleMapping> {
    // Check if already mapped
    if (this.tsGroupToMapping.has(data.tsServerGroupId)) {
      throw new BridgeError(`TeamSpeak group ${data.tsServerGroupId} already mapped`, 'ALREADY_MAPPED', 409);
    }
    if (this.discordRoleToMapping.has(data.discordRoleId)) {
      throw new BridgeError(`Discord role ${data.discordRoleId} already mapped`, 'ALREADY_MAPPED', 409);
    }

    const now = new Date();
    const mapping: RoleMapping = {
      ...data,
      id: this.generateMappingId(),
      createdAt: now,
      updatedAt: now,
    };

    this.mappings.set(mapping.id, mapping);
    this.tsGroupToMapping.set(mapping.tsServerGroupId, mapping.id);
    this.discordRoleToMapping.set(mapping.discordRoleId, mapping.id);

    logger.info({
      mappingId: mapping.id,
      tsGroup: mapping.tsGroupName,
      discordRole: mapping.discordRoleName,
    }, 'Role mapped');

    this.emit('role:mapped', mapping);
    return mapping;
  }

  async deleteMapping(mappingId: string): Promise<boolean> {
    const mapping = this.mappings.get(mappingId);
    if (!mapping) {
      return false;
    }

    this.mappings.delete(mappingId);
    this.tsGroupToMapping.delete(mapping.tsServerGroupId);
    this.discordRoleToMapping.delete(mapping.discordRoleId);

    logger.info({
      mappingId,
      tsGroup: mapping.tsGroupName,
      discordRole: mapping.discordRoleName,
    }, 'Role unmapped');

    this.emit('role:unmapped', mappingId);
    return true;
  }

  async updateMapping(mappingId: string, data: Partial<Omit<RoleMapping, 'id' | 'createdAt' | 'tsServerGroupId' | 'discordRoleId'>>): Promise<RoleMapping | undefined> {
    const mapping = this.mappings.get(mappingId);
    if (!mapping) {
      return undefined;
    }

    const updatedMapping = { ...mapping, ...data, updatedAt: new Date() };
    this.mappings.set(mappingId, updatedMapping);

    logger.debug({ mappingId }, 'Role mapping updated');
    return updatedMapping;
  }

  /**
   * Get Discord role ID for a TeamSpeak group
   */
  getDiscordRoleForTSGroup(tsServerGroupId: string): string | undefined {
    return this.getMappingByTSGroup(tsServerGroupId)?.discordRoleId;
  }

  /**
   * Get TeamSpeak group ID for a Discord role
   */
  getTSGroupForDiscordRole(discordRoleId: string): string | undefined {
    return this.getMappingByDiscordRole(discordRoleId)?.tsServerGroupId;
  }

  /**
   * Sync role assignments for a linked user
   */
  async syncUserRoles(userLink: { tsUniqueId: string; discordId: string }, tsClient: any, discordClient: any): Promise<void> {
    // Get user's TS groups
    const tsClientData = tsClient.getTSClients?.().find((c: any) => c.clientUniqueIdentifier === userLink.tsUniqueId);
    if (!tsClientData) return;

    const tsGroups = tsClientData.clientServergroups?.split(',').map((s: string) => s.trim()).filter(Boolean) || [];

    for (const tsGroupId of tsGroups) {
      const mapping = this.getMappingByTSGroup(tsGroupId);
      if (mapping && mapping.syncEnabled) {
        try {
          const discordGuild = discordClient.guilds.cache.get(this.config.discord.guildId);
          if (!discordGuild) continue;

          const member = await discordGuild.members.fetch(userLink.discordId).catch(() => null);
          if (!member) continue;

          const hasRole = member.roles.cache.has(mapping.discordRoleId);
          if (!hasRole) {
            await member.roles.add(mapping.discordRoleId);
            logger.debug({
              discordId: userLink.discordId,
              tsGroup: mapping.tsGroupName,
              discordRole: mapping.discordRoleName,
            }, 'Synced TS group to Discord role');
          }
        } catch (error) {
          logger.error({ error: String(error) }, 'Failed to sync TS group to Discord role');
        }
      }
    }

    // Sync Discord roles to TS (if user has Discord role that maps to TS group)
    const discordGuild = discordClient.guilds.cache.get(this.config.discord.guildId);
    if (discordGuild) {
      const member = await discordGuild.members.fetch(userLink.discordId).catch(() => null);
      if (member) {
        for (const [roleId] of member.roles.cache) {
          const mapping = this.getMappingByDiscordRole(roleId);
          if (mapping && mapping.syncEnabled) {
            // Add TS server group
            try {
              await tsClient.addServerGroup?.(userLink.tsUniqueId, mapping.tsServerGroupId);
              logger.debug({
                tsUniqueId: userLink.tsUniqueId,
                discordRole: mapping.discordRoleName,
                tsGroup: mapping.tsGroupName,
              }, 'Synced Discord role to TS group');
            } catch (error) {
              logger.error({ error: String(error) }, 'Failed to sync Discord role to TS group');
            }
          }
        }
      }
    }
  }

  private generateMappingId(): string {
    return `rolemap-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

export function createRoleMappingManager(config: Config): RoleMappingManager {
  return new RoleMappingManager(config);
}