/**
 * MCP Server for Expo DevTools
 *
 * Provides tools similar to Chrome DevTools MCP for React Native/Expo Go apps.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ExpoDevToolsClient } from './client.js';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Create the client (WebSocket server that app connects to)
const devToolsPort = parseInt(process.env.EXPO_DEVTOOLS_PORT || '19876', 10);
const client = new ExpoDevToolsClient(devToolsPort);

// Start the WebSocket server immediately
client.startServer().then((started) => {
  if (started) {
    console.error(
      `[expo-devtools-mcp] WebSocket server ready on port ${devToolsPort}`
    );
  }
});

// Create the MCP server
const server = new McpServer({
  name: 'expo-devtools',
  version: '1.0.0',
});

// Tool: connection_status
server.tool(
  'connection_status',
  'Check if connected to the Expo Go app',
  {},
  async () => {
    const connected = client.isConnected();

    if (!connected) {
      return {
        content: [
          {
            type: 'text',
            text: `Not connected. WebSocket server running on port ${client.getPort()}.\n\nMake sure:\n1. Expo Go app is running with DevToolsProvider\n2. App is configured to connect to ws://YOUR_COMPUTER_IP:${client.getPort()}\n3. Device is on the same network as your computer`,
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: 'Connected to Expo Go app',
        },
      ],
    };
  }
);

// Tool: take_snapshot
server.tool(
  'take_snapshot',
  'Get the accessibility tree of the current screen with UIDs for each interactive element',
  {},
  async () => {
    const response = await client.sendRequest({
      id: `snapshot_${Date.now()}`,
      type: 'snapshot',
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    const data = response.data as {
      screen: string;
      elements: Array<{
        uid: string;
        role: string;
        name: string;
        bounds: { x: number; y: number; width: number; height: number };
      }>;
      dimensions: { width: number; height: number };
    };

    let output = `Screen: ${data.screen}\n`;
    output += `Dimensions: ${data.dimensions.width}x${data.dimensions.height}\n\n`;
    output += `Elements (${data.elements.length}):\n`;
    output += '─'.repeat(60) + '\n';

    for (const elem of data.elements) {
      output += `[${elem.uid}] ${elem.role}: "${elem.name}"\n`;
      output += `    bounds: (${elem.bounds.x}, ${elem.bounds.y}, ${elem.bounds.width}x${elem.bounds.height})\n`;
    }

    return {
      content: [
        {
          type: 'text',
          text: output,
        },
      ],
    };
  }
);

// Tool: take_screenshot
server.tool(
  'take_screenshot',
  'Capture a screenshot of the current screen',
  {},
  async () => {
    const response = await client.sendRequest({
      id: `screenshot_${Date.now()}`,
      type: 'screenshot',
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    const data = response.data as { image: string; format: string };

    // Remove data URI prefix if present
    let base64 = data.image;
    const dataUriMatch = base64.match(/^data:image\/\w+;base64,(.+)$/);
    if (dataUriMatch) {
      base64 = dataUriMatch[1];
    }

    // Clean whitespace
    base64 = base64.replace(/[\s\r\n]/g, '');

    // Fix padding if needed
    const padding = base64.length % 4;
    if (padding > 0) {
      base64 += '='.repeat(4 - padding);
    }

    // Save to temp file and return path for Claude to read
    const tempDir = os.tmpdir();
    const timestamp = Date.now();
    const filename = `expo-screenshot-${timestamp}.png`;
    const filepath = path.join(tempDir, filename);

    try {
      const buffer = Buffer.from(base64, 'base64');
      fs.writeFileSync(filepath, buffer);
      console.error(
        `[take_screenshot] Saved to: ${filepath} (${buffer.length} bytes)`
      );

      return {
        content: [
          {
            type: 'text',
            text: `Screenshot saved to: ${filepath} (${buffer.length} bytes)\n\nUse the Read tool to view this image.`,
          },
        ],
      };
    } catch (err) {
      console.error(`[take_screenshot] Failed to save: ${err}`);
      return {
        content: [
          {
            type: 'text',
            text: `Failed to save screenshot: ${err}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// Tool: tap
server.tool(
  'tap',
  'Tap on an element by its UID from the snapshot',
  {
    uid: z
      .string()
      .describe('The UID of the element to tap (from take_snapshot)'),
  },
  async ({ uid }) => {
    const response = await client.sendRequest({
      id: `tap_${Date.now()}`,
      type: 'tap',
      payload: { uid },
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `Tapped element: ${uid}`,
        },
      ],
    };
  }
);

// Tool: fill
server.tool(
  'fill',
  'Fill a text input with the specified text',
  {
    uid: z
      .string()
      .describe('The UID of the input element (from take_snapshot)'),
    text: z.string().describe('The text to fill in'),
  },
  async ({ uid, text }) => {
    const response = await client.sendRequest({
      id: `fill_${Date.now()}`,
      type: 'fill',
      payload: { uid, text },
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `Filled element ${uid} with: "${text}"`,
        },
      ],
    };
  }
);

// Tool: scroll
server.tool(
  'scroll',
  'Scroll in the specified direction',
  {
    direction: z
      .enum(['up', 'down', 'left', 'right'])
      .describe('Direction to scroll'),
  },
  async ({ direction }) => {
    const response = await client.sendRequest({
      id: `scroll_${Date.now()}`,
      type: 'scroll',
      payload: { direction },
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `Scrolled ${direction}`,
        },
      ],
    };
  }
);

// Tool: navigate
server.tool(
  'navigate',
  'Navigate to a specific route in the Expo Router app',
  {
    route: z
      .string()
      .describe(
        'The route to navigate to (e.g., "/(tabs)", "/(auth)/login", "/settings")'
      ),
  },
  async ({ route }) => {
    const response = await client.sendRequest({
      id: `navigate_${Date.now()}`,
      type: 'navigate',
      payload: { route },
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `Navigated to: ${route}`,
        },
      ],
    };
  }
);

// Tool: get_logs
server.tool(
  'get_logs',
  'Get recent console logs from the app',
  {},
  async () => {
    const response = await client.sendRequest({
      id: `logs_${Date.now()}`,
      type: 'logs',
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    const data = response.data as {
      logs: Array<{ level: string; message: string; timestamp: number }>;
    };

    if (data.logs.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'No logs captured',
          },
        ],
      };
    }

    let output = `Console Logs (${data.logs.length}):\n`;
    output += '─'.repeat(60) + '\n';

    for (const log of data.logs) {
      const time = new Date(log.timestamp).toISOString().slice(11, 23);
      const level = log.level.toUpperCase().padEnd(5);
      output += `[${time}] ${level} ${log.message}\n`;
    }

    return {
      content: [
        {
          type: 'text',
          text: output,
        },
      ],
    };
  }
);

// Tool: get_state
server.tool(
  'get_state',
  'Get the current state from Zustand stores',
  {
    store: z
      .string()
      .optional()
      .describe(
        'Name of the store to get state from. If omitted, lists all available stores.'
      ),
  },
  async ({ store }) => {
    const response = await client.sendRequest({
      id: `state_${Date.now()}`,
      type: 'state',
      payload: store ? { store } : undefined,
    });

    if (!response.success) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${response.error}`,
          },
        ],
        isError: true,
      };
    }

    const data = response.data as {
      stores?: string[];
      store?: string;
      state?: unknown;
    };

    if (data.stores) {
      return {
        content: [
          {
            type: 'text',
            text: `Available Zustand stores:\n${data.stores.map((s) => `  - ${s}`).join('\n')}`,
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `Store: ${data.store}\n\n${JSON.stringify(data.state, null, 2)}`,
        },
      ],
    };
  }
);

export { server };
