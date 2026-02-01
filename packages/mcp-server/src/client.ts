/**
 * WebSocket Server for Expo DevTools
 *
 * The Expo app connects TO this server (reverse connection pattern).
 * This allows the MCP to control the app without requiring the app
 * to expose a server.
 */

import { WebSocketServer, WebSocket } from 'ws';

export interface DevToolsRequest {
  id: string;
  type:
    | 'ping'
    | 'screenshot'
    | 'snapshot'
    | 'tap'
    | 'fill'
    | 'scroll'
    | 'navigate'
    | 'logs'
    | 'state';
  payload?: {
    uid?: string;
    text?: string;
    direction?: 'up' | 'down' | 'left' | 'right';
    route?: string;
    store?: string;
  };
}

export interface DevToolsResponse {
  id: string;
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface SnapshotNode {
  uid: string;
  role: string;
  name: string;
  value?: string;
  bounds: { x: number; y: number; width: number; height: number };
  children?: SnapshotNode[];
}

export class ExpoDevToolsClient {
  private wss: WebSocketServer | null = null;
  private clientSocket: WebSocket | null = null;
  private port: number;
  private connected = false;
  private pendingRequests = new Map<
    string,
    {
      resolve: (response: DevToolsResponse) => void;
      reject: (error: Error) => void;
      timeout: NodeJS.Timeout;
    }
  >();
  private serverStarted = false;

  constructor(port: number = 19876) {
    this.port = port;
  }

  async startServer(): Promise<boolean> {
    if (this.serverStarted) {
      return true;
    }

    return new Promise((resolve) => {
      try {
        console.error(
          `[ExpoDevTools] Starting WebSocket server on port ${this.port}...`
        );

        this.wss = new WebSocketServer({ port: this.port });

        this.wss.on('listening', () => {
          console.error(
            `[ExpoDevTools] WebSocket server listening on ws://0.0.0.0:${this.port}`
          );
          this.serverStarted = true;
          resolve(true);
        });

        this.wss.on('connection', (ws, req) => {
          const clientIP = req.socket.remoteAddress;
          console.error(`[ExpoDevTools] App connected from ${clientIP}`);
          this.clientSocket = ws;
          this.connected = true;

          ws.on('message', (data) => {
            this.handleMessage(data.toString());
          });

          ws.on('close', () => {
            console.error('[ExpoDevTools] App disconnected');
            this.clientSocket = null;
            this.connected = false;
          });

          ws.on('error', (error) => {
            console.error('[ExpoDevTools] WebSocket error:', error.message);
          });
        });

        this.wss.on('error', (error: NodeJS.ErrnoException) => {
          if (error.code === 'EADDRINUSE') {
            console.error(
              `[ExpoDevTools] Port ${this.port} already in use - server may already be running`
            );
            this.serverStarted = true;
            resolve(true);
          } else {
            console.error('[ExpoDevTools] Server error:', error.message);
            resolve(false);
          }
        });

        // Give the server time to start
        setTimeout(() => {
          if (!this.serverStarted) {
            resolve(false);
          }
        }, 3000);
      } catch (error) {
        console.error('[ExpoDevTools] Failed to start server:', error);
        resolve(false);
      }
    });
  }

  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as DevToolsResponse;

      if (message.id && this.pendingRequests.has(message.id)) {
        const pending = this.pendingRequests.get(message.id)!;
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(message.id);
        pending.resolve(message);
      }
    } catch (error) {
      console.error('[ExpoDevTools] Failed to parse message:', error);
    }
  }

  async connect(): Promise<boolean> {
    if (!this.serverStarted) {
      await this.startServer();
    }
    return this.connected;
  }

  async sendRequest(
    request: DevToolsRequest,
    timeoutMs = 30000
  ): Promise<DevToolsResponse> {
    if (!this.serverStarted) {
      await this.startServer();
    }

    if (!this.connected || !this.clientSocket) {
      return {
        id: request.id,
        success: false,
        error: `Not connected to Expo Go app. The app must connect to ws://YOUR_IP:${this.port}. Check the DevToolsProvider in the app.`,
      };
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(request.id);
        resolve({
          id: request.id,
          success: false,
          error: 'Request timeout - app may not be responding',
        });
      }, timeoutMs);

      this.pendingRequests.set(request.id, {
        resolve,
        reject: (err) =>
          resolve({ id: request.id, success: false, error: err.message }),
        timeout,
      });

      try {
        this.clientSocket!.send(JSON.stringify(request));
      } catch (error) {
        clearTimeout(timeout);
        this.pendingRequests.delete(request.id);
        resolve({
          id: request.id,
          success: false,
          error: `Failed to send request: ${error}`,
        });
      }
    });
  }

  isConnected(): boolean {
    return this.connected;
  }

  getPort(): number {
    return this.port;
  }

  disconnect(): void {
    if (this.clientSocket) {
      this.clientSocket.close();
      this.clientSocket = null;
    }
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    this.connected = false;
    this.serverStarted = false;

    for (const [, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Disconnected'));
    }
    this.pendingRequests.clear();
  }
}
