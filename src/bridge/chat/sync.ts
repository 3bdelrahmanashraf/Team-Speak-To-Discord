/**
 * Chat Synchronization Module
 * Handles bidirectional message relay between TeamSpeak and Discord
 */

import { EventEmitter } from 'node:events';
import { createLogger } from '../../shared/utils/logger.js';
import { BridgeError } from '../../shared/utils/errors.js';
import type { ChatConfig, ChannelMapping, TSClient, DiscordMessage } from '../../shared/types/index.js';

const logger = createLogger('bridge:chat');

export interface ChatSyncEvents {
  'ts:message': [string, string, TSClient, number, string];
  'dc:message': [DiscordMessage];
  'message:synced': [string, string];
  'message:error': [Error, string];
  'mention:ts_poke': [string, string];
  'command:execute': [string, string, string[]];
  'reaction:sync': [string, string, string];
  'edit:teamspeak': [{ tsMessageId: string; newContent: string }];
  'delete:teamspeak': [{ tsMessageId: string }];
  'edit:discord': [{ dcMessageId: string; newContent: string }];
  'delete:discord': [{ dcMessageId: string }];
  'send:discord': [{ channelId: string; content: string; options?: { embeds?: any[]; files?: any[] } }];
  'send:teamspeak': [{ channelId: string; content: string }];
  'send:teamspeak:private': [{ targetId: string; message: string }];
  'send:discord:dm': [{ userId: string; message: string }];
}

export interface MessageMapping {
  tsMessageId?: string;
  dcMessageId?: string;
  tsThreadId?: string;
  dcThreadId?: string;
  timestamp: number;
  authorTsId?: string;
  authorDcId?: string;
}

export interface MentionMapping {
  discordUserId: string;
  tsUniqueId: string;
  tsNickname: string;
}

interface InternalChannelMapping {
  tsChannelId: string;
  discordChannelIds: string | string[];
  type: 'voice' | 'text' | 'both';
  syncMessages: boolean;
}

export class ChatSync extends EventEmitter<ChatSyncEvents> {
  private config: ChatConfig;
  private channelMappings: Map<string, InternalChannelMapping> = new Map();
  private messageCache: Map<string, MessageMapping> = new Map();
  private mentionMappings: Map<string, MentionMapping> = new Map();
  private messageIdCounter: number = 0;

  constructor(config: ChatConfig) {
    super();
    this.config = config;
    this.setMaxListeners(100);
  }

  setChannelMappings(mappings: Map<string, ChannelMapping>): void {
    this.channelMappings.clear();
    for (const [key, mapping] of mappings) {
      this.channelMappings.set(key, {
        tsChannelId: mapping.tsChannelId,
        discordChannelIds: mapping.discordChannelIds,
        type: mapping.type,
        syncMessages: mapping.syncMessages,
      });
    }
    logger.debug({ count: this.channelMappings.size }, 'Updated channel mappings');
  }

  setMentionMappings(mappings: Map<string, MentionMapping>): void {
    this.mentionMappings = mappings;
    logger.debug({ count: mappings.size }, 'Updated mention mappings');
  }

  updateConfig(config: Partial<ChatConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): typeof this.config {
    return { ...this.config };
  }

  async handleTSMessage(
    clid: string,
    message: string,
    client: { clid: string; clientNickname: string; clientUniqueIdentifier: string; cid: string },
    targetMode: number,
    target: string
  ): Promise<void> {
    if (!this.config.syncEnabled) return;
    try {
      const trimmed = message.trim();
      if (!trimmed) return;
      const mapping = this.findDiscordMappingForTS(client.cid);
      if (!mapping) {
        logger.debug({ tsChannelId: client.cid }, 'No Discord mapping for TS channel');
        return;
      }
      if (trimmed.startsWith('!') || trimmed.startsWith('/')) {
        await this.handleTSCommand(clid, trimmed, client, mapping);
        return;
      }
      const formattedMessage = this.formatTSMessageForDiscord(client.clientNickname, trimmed);
      // Send to all mapped Discord channels
      for (const discordChannelId of mapping.discordChannelIds) {
        await this.sendToDiscord(discordChannelId, formattedMessage);
      }
      const cacheKey = `ts:${client.clid}:${Date.now()}`;
      this.messageCache.set(cacheKey, { tsMessageId: `${client.clid}-${Date.now()}`, dcMessageId: mapping.discordChannelIds[0], timestamp: Date.now(), authorTsId: client.clientUniqueIdentifier });
      logger.debug({ clid: client.clid, dcChannelIds: mapping.discordChannelIds }, 'Synced TS -> DC message');
      this.emit('ts:message', client.clid, message, client as any, targetMode, target);
    } catch (error) {
      logger.error({ error }, 'Failed to sync TS -> DC message');
      this.emit('message:error', error as Error, 'ts->dc');
    }
  }

  private async handleTSCommand(
    clid: string,
    message: string,
    client: { clid: string; clientNickname: string; clientUniqueIdentifier: string; cid: string },
    mapping: { discordChannelIds: string[] }
  ): Promise<void> {
    const parts = message.slice(1).split(' ');
    const command = parts[0]?.toLowerCase() ?? '';
    const args = parts.slice(1);
    if (!command) return;
    logger.debug({ clid, command, args }, 'TS command received');
    this.emit('command:execute', 'teamspeak', command, args);
    const response = await this.executeCommand(command, args, client);
    if (response) {
      for (const discordChannelId of mapping.discordChannelIds) {
        await this.sendToDiscord(discordChannelId, `🤖 **${client.clientNickname}** executed \`${command}\`:\n${response}`);
      }
    }
  }

  private async executeCommand(command: string, args: string[], client: any): Promise<string | null> {
    switch (command) {
      case 'help':
        return 'Available commands: `!help`, `!ping`, `!info`, `!users`, `!channels`';
      case 'ping':
        return '🏓 Pong!';
      case 'info':
        return `Bridge is running. Connected to TeamSpeak and Discord.`;
      case 'users':
        return `TS Users: ${this.getTSUserCount()}, Discord Users: ${this.getDCUserCount()}`;
      case 'channels':
        return `Mapped channels: ${this.channelMappings.size}`;
      default:
        return `Unknown command: ${command}. Use !help for list.`;
    }
  }

  private formatTSMessageForDiscord(nickname: string, message: string): string {
    let formatted = message;
    formatted = this.convertBBCodeToMarkdown(formatted);
    formatted = this.convertTSMentionsToDiscord(formatted);
    if (this.config.maxMessageLength && formatted.length > this.config.maxMessageLength) {
      formatted = formatted.substring(0, this.config.maxMessageLength - 3) + '...';
    }
    if (this.config.showUserBadges) {
      formatted = `**${this.escapeMarkdown(nickname)}**: ${formatted}`;
    } else {
      formatted = `${this.escapeMarkdown(nickname)}: ${formatted}`;
    }
    if (this.config.showTimestamps) {
      const timestamp = new Date().toLocaleTimeString();
      formatted = `[\`${timestamp}\`] ${formatted}`;
    }
    return formatted;
  }

  private convertBBCodeToMarkdown(text: string): string {
    return text
      .replace(/\[b\](.*?)\[\/b\]/gi, '**$1**')
      .replace(/\[i\](.*?)\[\/i\]/gi, '*$1*')
      .replace(/\[u\](.*?)\[\/u\]/gi, '__$1__')
      .replace(/\[s\](.*?)\[\/s\]/gi, '~~$1~~')
      .replace(/\[color=(.*?)\](.*?)\[\/color\]/gi, '$2')
      .replace(/\[url=(.*?)\](.*?)\[\/url\]/gi, '[$2]($1)')
      .replace(/\[url\](.*?)\[\/url\]/gi, '$1')
      .replace(/\[img\](.*?)\[\/img\]/gi, '$1')
      .replace(/\[code\](.*?)\[\/code\]/gi, '```\n$1\n```')
      .replace(/\[quote\](.*?)\[\/quote\]/gi, '> $1');
  }

  private convertTSMentionsToDiscord(text: string): string {
    return text;
  }

  private escapeMarkdown(text: string): string {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/\*/g, '\\*')
      .replace(/_/g, '\\_')
      .replace(/~/g, '\\~')
      .replace(/\|/g, '\\|')
      .replace(/`/g, '\\`')
      .replace(/>/g, '\\>')
      .replace(/#/g, '\\#')
      .replace(/-/g, '\\-')
      .replace(/\./g, '\\.');
  }

  private findDiscordMappingForTS(tsChannelId: string): { discordChannelIds: string[] } | null {
    for (const [, mapping] of this.channelMappings) {
      if (mapping.tsChannelId === tsChannelId && mapping.syncMessages) {
        const ids = Array.isArray(mapping.discordChannelIds) ? mapping.discordChannelIds : [mapping.discordChannelIds];
        return { discordChannelIds: ids };
      }
    }
    return null;
  }

  async handleDiscordMessage(message: {
    id: string;
    content: string;
    authorId: string;
    authorName: string;
    channelId: string;
    guildId?: string;
    timestamp: Date;
    editedTimestamp?: Date | null;
    embeds?: any[];
    attachments?: any[];
    mentions?: { users: string[]; roles: string[] };
    referencedMessage?: { id: string } | null;
  }): Promise<void> {
    if (!this.config.syncEnabled) return;
    try {
      const trimmed = message.content.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('!') || trimmed.startsWith('/')) {
        await this.handleDiscordCommand(message);
        return;
      }
      if (message.mentions?.users && message.mentions.users.length > 0) {
        await this.handleMentions(message);
      }
      const mapping = this.findTSMappingForDC(message.channelId);
      if (!mapping) {
        logger.debug({ dcChannelId: message.channelId }, 'No TS mapping for Discord channel');
        return;
      }
      const formattedMessage = this.formatDiscordMessageForTS(message);
      await this.sendToTeamSpeak(mapping.tsChannelId, formattedMessage);
      const cacheKey = `dc:${message.id}`;
      this.messageCache.set(cacheKey, { dcMessageId: message.id, tsMessageId: `dc-${message.id}`, timestamp: Date.now(), authorDcId: message.authorId });
      logger.debug({ dcChannelId: message.channelId, tsChannelId: mapping.tsChannelId }, 'Synced DC -> TS message');
      this.emit('dc:message', message as any);
    } catch (error) {
      logger.error({ error }, 'Failed to sync DC -> TS message');
      this.emit('message:error', error as Error, 'dc->ts');
    }
  }

  private async handleDiscordCommand(message: any): Promise<void> {
    const parts = message.content.slice(1).split(' ');
    const command = parts[0]?.toLowerCase() ?? '';
    const args = parts.slice(1);
    if (!command) return;
    logger.debug({ authorId: message.authorId, command, args }, 'Discord command received');
    if (command === 'poke' && message.mentions?.users?.[0]) {
      const targetUserId = message.mentions.users[0];
      const mapping = this.mentionMappings.get(targetUserId);
      if (mapping) {
        this.emit('mention:ts_poke', message.authorId, mapping.tsUniqueId);
        await this.sendToDiscord(message.channelId, `🔔 Poked **${mapping.tsNickname}** on TeamSpeak!`);
      } else {
        await this.sendToDiscord(message.channelId, '❌ User not linked to TeamSpeak.');
      }
      return;
    }
    this.emit('command:execute', 'discord', command, args);
    const response = await this.executeCommand(command, args, { id: message.authorId, name: message.authorName });
    if (response) {
      await this.sendToDiscord(message.channelId, response);
    }
  }

  private async handleMentions(message: any): Promise<void> {
    for (const userId of message.mentions.users) {
      const mapping = this.mentionMappings.get(userId);
      if (mapping) {
        this.emit('mention:ts_poke', message.authorId, mapping.tsUniqueId);
        logger.debug({ discordUserId: userId, tsUniqueId: mapping.tsUniqueId }, 'Discord mention -> TS poke');
      }
    }
  }

  private formatDiscordMessageForTS(message: { content: string; authorName: string; embeds?: any[]; attachments?: any[] }): string {
    let formatted = message.content;
    formatted = this.convertMarkdownToBBCode(formatted);

    if (message.embeds && message.embeds.length > 0) {
      for (const embed of message.embeds) {
        if (embed.title) formatted += `\n[b]${embed.title}[/b]`;
        if (embed.description) formatted += `\n${embed.description}`;
        if (embed.url) formatted += `\n${embed.url}`;
        if (embed.fields) {
          for (const field of embed.fields) {
            formatted += `\n[b]${field.name}[/b]: ${field.value}`;
          }
        }
        if (embed.footer?.text) formatted += `\n[i]${embed.footer.text}[/i]`;
      }
    }

    if (this.config.embedImages && message.attachments && message.attachments.length > 0) {
      for (const attachment of message.attachments) {
        if (attachment.contentType?.startsWith('image/')) {
          formatted += `\n[img]${attachment.url}[/img]`;
        } else {
          formatted += `\n[url=${attachment.url}][File: ${attachment.name}][/url]`;
        }
      }
    }

    if (this.config.showUserBadges) {
      formatted = `[b]${this.escapeTSNickname(message.authorName)}[/b]: ${formatted}`;
    } else {
      formatted = `${this.escapeTSNickname(message.authorName)}: ${formatted}`;
    }

    if (this.config.showTimestamps) {
      const timestamp = new Date().toLocaleTimeString();
      formatted = `[${timestamp}] ${formatted}`;
    }

    return formatted;
  }

  private convertMarkdownToBBCode(text: string): string {
    let result = text;
    result = result.replace(/\*\*(.*?)\*\*/g, '[b]$1[/b]');
    result = result.replace(/\*(.*?)\*/g, '[i]$1[/i]');
    result = result.replace(/__(.*?)__/g, '[u]$1[/u]');
    result = result.replace(/~~(.*?)~~/g, '[s]$1[/s]');
    result = result.replace(/`([^`]+)`/g, '[code]$1[/code]');
    result = result.replace(/```([\s\S]*?)```/g, '[code]$1[/code]');
    result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '[url=$2]$1[/url]');
    result = result.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '[img]$2[/img]');
    result = result.replace(/^>\s*(.+)$/gm, '[quote]$1[/quote]');
    result = result.replace(/^•\s+(.+)$/gm, '[*]$1');
    result = result.replace(/^\d+\.\s+(.+)$/gm, '[#]$1');
    result = result.replace(/\|\|([^|]+)\|\|/g, '[spoiler]$1[/spoiler]');
    result = result.replace(/^###\s+(.+)$/gm, '[size=14][b]$1[/b][/size]');
    result = result.replace(/^##\s+(.+)$/gm, '[size=16][b]$1[/b][/size]');
    result = result.replace(/^#\s+(.+)$/gm, '[size=18][b]$1[/b][/size]');
    return result;
  }

  private escapeTSNickname(nickname: string): string {
    return nickname
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
      .replace(/\|/g, '\\|')
      .replace(/:/g, '\\:');
  }

  private findTSMappingForDC(discordChannelId: string): { tsChannelId: string } | null {
    for (const [, mapping] of this.channelMappings) {
      const ids = Array.isArray(mapping.discordChannelIds) ? mapping.discordChannelIds : [mapping.discordChannelIds];
      if (ids.includes(discordChannelId) && mapping.syncMessages) {
        return { tsChannelId: mapping.tsChannelId };
      }
    }
    return null;
  }

  async handleDiscordMessageEdit(message: { id: string; content: string; channelId: string }): Promise<void> {
    const cacheKey = `dc:${message.id}`;
    const cached = this.messageCache.get(cacheKey);
    if (cached?.tsMessageId) {
      this.emit('edit:teamspeak', { tsMessageId: cached.tsMessageId, newContent: message.content });
    }
  }

  async handleDiscordMessageDelete(messageId: string): Promise<void> {
    const cacheKey = `dc:${messageId}`;
    const cached = this.messageCache.get(cacheKey);
    if (cached?.tsMessageId) {
      this.emit('delete:teamspeak', { tsMessageId: cached.tsMessageId });
    }
    this.messageCache.delete(cacheKey);
  }

  async handleTSMessageEdit(tsMessageId: string, newContent: string): Promise<void> {
    for (const [key, value] of this.messageCache) {
      if (value.tsMessageId === tsMessageId && value.dcMessageId) {
        this.emit('edit:discord', { dcMessageId: value.dcMessageId, newContent });
        break;
      }
    }
  }

  async handleTSMessageDelete(tsMessageId: string): Promise<void> {
    for (const [key, value] of this.messageCache) {
      if (value.tsMessageId === tsMessageId && value.dcMessageId) {
        this.emit('delete:discord', { dcMessageId: value.dcMessageId });
        this.messageCache.delete(key);
        break;
      }
    }
  }

  async handleDiscordReactionAdd(reaction: { messageId: string; emoji: { name?: string; id?: string } }, userId: string): Promise<void> {
    const cacheKey = `dc:${reaction.messageId}`;
    const cached = this.messageCache.get(cacheKey);
    if (cached?.tsMessageId) {
      const emoji = reaction.emoji.name || reaction.emoji.id || '';
      this.emit('reaction:sync', 'discord', cached.tsMessageId, emoji);
    }
  }

  async handleDiscordReactionRemove(reaction: { messageId: string; emoji: { name?: string; id?: string } }, userId: string): Promise<void> {
    const cacheKey = `dc:${reaction.messageId}`;
    const cached = this.messageCache.get(cacheKey);
    if (cached?.tsMessageId) {
      const emoji = reaction.emoji.name || reaction.emoji.id || '';
      this.emit('reaction:sync', 'discord', cached.tsMessageId, emoji);
    }
  }

  async handleDiscordThreadCreate(thread: { id: string; name: string; parentId: string }): Promise<void> {
    const mapping = this.findTSMappingForDC(thread.parentId);
    if (mapping) {
      logger.debug({ threadId: thread.id, tsChannelId: mapping.tsChannelId }, 'Discord thread created for mapped channel');
    }
  }

  async handleDiscordThreadDelete(thread: { id: string; parentId: string }): Promise<void> {
  }

  async sendToDiscord(discordChannelId: string, content: string, options?: { embeds?: any[]; files?: any[] }): Promise<string> {
    const messageId = `dc-${++this.messageIdCounter}`;
    this.emit('send:discord', { channelId: discordChannelId, content, options });
    return messageId;
  }

  async sendToTeamSpeak(tsChannelId: string, content: string): Promise<void> {
    this.emit('send:teamspeak', { channelId: tsChannelId, content });
  }

  async sendTSPrivateMessage(targetId: string, message: string): Promise<void> {
    this.emit('send:teamspeak:private', { targetId, message });
  }

  async sendDiscordDM(userId: string, message: string): Promise<void> {
    this.emit('send:discord:dm', { userId, message });
  }

  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: this.messageCache.size,
      entries: Array.from(this.messageCache.keys()),
    };
  }

  clearCache(): void {
    this.messageCache.clear();
  }

  getTSUserCount(): number {
    return 0;
  }

  getDCUserCount(): number {
    return 0;
  }

  registerCommandHandler(command: string, handler: (args: string[], context: any) => Promise<string>): void {
  }
}

export function createChatSync(config: ChatConfig): ChatSync {
  return new ChatSync(config);
}