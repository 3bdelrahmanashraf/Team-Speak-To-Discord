/**
 * TeamSpeak to Discord Bridge - Main Exports
 */

// Discord
export { createDiscordClient, DiscordClient, registerBuiltinCommands } from './discord/index.js';

// Bridge
export * from './bridge/index.js';

// Shared
export * from './shared/types/index.js';
export * from './shared/utils/errors.js';

// Factory functions
import { bridgeCore } from './bridge/index.js';

export function createBridgeCore(config: any) {
  return bridgeCore;
}

export { bridgeCore };