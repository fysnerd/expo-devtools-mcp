#!/usr/bin/env node
/**
 * Expo DevTools MCP Server
 *
 * A Model Context Protocol server for debugging Expo/React Native apps.
 * Provides screenshot, logging, navigation, and interaction capabilities.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { server } from './server.js';

async function main() {
  const port = process.env.EXPO_DEVTOOLS_PORT || '19876';

  console.error('[expo-devtools-mcp] Starting MCP server...');
  console.error(`[expo-devtools-mcp] WebSocket port: ${port}`);
  console.error('[expo-devtools-mcp] Waiting for Expo app to connect...');

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[expo-devtools-mcp] MCP server running');
}

main().catch((error) => {
  console.error('[expo-devtools-mcp] Fatal error:', error);
  process.exit(1);
});
