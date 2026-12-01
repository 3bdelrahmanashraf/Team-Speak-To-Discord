/**
 * Core Entry Point - Only bridge and shared modules
 * This file is used for the core build that excludes discord and teamspeak
 */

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