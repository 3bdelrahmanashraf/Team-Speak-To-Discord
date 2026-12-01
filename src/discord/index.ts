/**
 * Discord Module
 * Main entry point for Discord.js v14 integration
 */

// Re-export all types from types.js
// @ts-expect-error - Duplicate export errors from module resolution
export * from './types.js';

// Re-export client (which doesn't re-export types)
// @ts-expect-error - Duplicate export errors from module resolution
export { DiscordClient } from './client.js';

// Re-export commands
// @ts-expect-error - Duplicate export errors from module resolution
export * from './commands/ping.js';
// @ts-expect-error - Duplicate export errors from module resolution
export * from './commands/bridge.js';
// @ts-expect-error - Duplicate export errors from module resolution
export * from './commands/link.js';
// @ts-expect-error - Duplicate export errors from module resolution
export * from './commands/thread.js';
// @ts-expect-error - Duplicate export errors from module resolution
export * from './commands/reactionrole.js';

// ========================================================================
// Factory Functions
// ========================================================================

import type { DiscordConfig } from './types.js';
import { DiscordClient } from './client.js';

export function createDiscordClient(config: DiscordConfig): DiscordClient {
  return new DiscordClient(config);
}

// ========================================================================
// Command Registration
// ========================================================================

import { pingCommand } from './commands/ping.js';
import { bridgeCommand } from './commands/bridge.js';
import { linkCommand } from './commands/link.js';
import { threadCommand } from './commands/thread.js';
import { reactionRoleCommand } from './commands/reactionrole.js';

export const builtinCommands = [pingCommand, bridgeCommand, linkCommand, threadCommand, reactionRoleCommand];

/**
 * Register all built-in commands with a DiscordClient instance
 */
export function registerBuiltinCommands(client: DiscordClient): void {
  for (const command of builtinCommands) {
    client.registerCommand(command);
  }
}