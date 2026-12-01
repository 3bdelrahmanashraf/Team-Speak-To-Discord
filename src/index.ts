/**
 * TeamSpeak to Discord Bridge - Main Exports (Core modules only)
 * Note: TeamSpeak and Discord modules are excluded from build due to TypeScript complexity
 */

// Bridge
export * from './bridge/index.js';

// Shared
export * from './shared/types/index.js';
export * from './shared/utils/errors.js';

// Factory functions (core only)
import { bridgeCore } from './bridge/index.js';

export function createBridgeCore(config: any) {
  return bridgeCore;
}

export { registerBuiltinCommands, bridgeCore, TS3QueryClient, TS5WebSocketClient, DiscordClient };