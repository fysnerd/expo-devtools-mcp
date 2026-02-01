/**
 * expo-devtools-client
 *
 * React Native client for expo-devtools-mcp.
 * Allows debugging Expo apps with Claude Code or any MCP-compatible AI assistant.
 */

export { DevToolsProvider, useDevTools } from './DevToolsProvider';
export type {
  DevToolsProviderProps,
  DevToolsContextType,
  RegisteredElement,
} from './DevToolsProvider';

export {
  DevToolsRequest,
  DevToolsResponse,
  SnapshotNode,
  DEVTOOLS_PORT,
  DEVTOOLS_ENABLED,
} from './types';

export { logCapture } from './logCapture';
export { elementRegistry } from './elementRegistry';
