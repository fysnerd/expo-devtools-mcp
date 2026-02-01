/**
 * Type definitions for expo-devtools-client
 */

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

export interface LogEntry {
  level: 'log' | 'warn' | 'error' | 'info' | 'debug';
  message: string;
  timestamp: number;
}

// Default port for the WebSocket connection
export const DEVTOOLS_PORT = 19876;

// Only enable in development mode
export const DEVTOOLS_ENABLED =
  typeof __DEV__ !== 'undefined' ? __DEV__ : false;
