/**
 * DevToolsProvider - React context provider for expo-devtools-mcp
 *
 * Wraps your app and provides debugging capabilities:
 * - Screenshot capture
 * - Console log forwarding
 * - Navigation control
 * - Element interaction (tap, fill)
 * - Zustand state inspection
 *
 * @example
 * ```tsx
 * // app/_layout.tsx
 * import { DevToolsProvider } from 'expo-devtools-client';
 *
 * export default function RootLayout() {
 *   return (
 *     <DevToolsProvider>
 *       <Stack />
 *     </DevToolsProvider>
 *   );
 * }
 * ```
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useCallback,
  useState,
} from 'react';
import {
  findNodeHandle,
  UIManager,
  ScrollView,
  Dimensions,
  Platform,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as FileSystem from 'expo-file-system/legacy';
import { useRouter, usePathname } from 'expo-router';

import { DevToolsRequest, DevToolsResponse, SnapshotNode, DEVTOOLS_PORT, DEVTOOLS_ENABLED } from './types';
import { elementRegistry, RegisteredElement } from './elementRegistry';
import { logCapture } from './logCapture';

export type { RegisteredElement };

export interface DevToolsProviderProps {
  children: React.ReactNode;
  /** Enable/disable DevTools (default: __DEV__) */
  enabled?: boolean;
  /** WebSocket port (default: 19876) */
  port?: number;
  /** Override auto-detected host IP */
  host?: string;
  /** Auto-connect on mount (default: true) */
  autoConnect?: boolean;
  /** Reconnection interval in ms (default: 3000) */
  reconnectInterval?: number;
}

export interface DevToolsContextType {
  /** Register an interactive element for tap/fill commands */
  registerElement: (element: Omit<RegisteredElement, 'uid'>) => string;
  /** Unregister an element */
  unregisterElement: (uid: string) => void;
  /** Register a Zustand store for state inspection */
  registerStore: (name: string, getState: () => unknown) => void;
  /** Check if connected to MCP server */
  isConnected: boolean;
}

const DevToolsContext = createContext<DevToolsContextType>({
  registerElement: () => '',
  unregisterElement: () => {},
  registerStore: () => {},
  isConnected: false,
});

export const useDevTools = () => useContext(DevToolsContext);

/**
 * Get the MCP server URL
 * Tries to auto-detect the host from Metro bundler, falls back to provided host or localhost
 */
function getMcpServerUrl(host?: string, port: number = DEVTOOLS_PORT): string {
  if (host) {
    return `ws://${host}:${port}`;
  }

  // Try to extract host from the bundle URL in development
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    // Android emulator uses 10.0.2.2 to reach host machine
    if (Platform.OS === 'android') {
      return `ws://10.0.2.2:${port}`;
    }

    // iOS simulator can use localhost
    // For physical devices, user should provide host prop
    return `ws://localhost:${port}`;
  }

  return `ws://localhost:${port}`;
}

export function DevToolsProvider({
  children,
  enabled = DEVTOOLS_ENABLED,
  port = DEVTOOLS_PORT,
  host,
  autoConnect = true,
  reconnectInterval = 3000,
}: DevToolsProviderProps) {
  const viewShotRef = useRef<ViewShot>(null);
  const router = useRouter();
  const pathname = usePathname();
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zustandStores = useRef<Record<string, () => unknown>>({});

  // Use refs for values that change but shouldn't trigger reconnection
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  // Register a Zustand store for state access
  const registerStore = useCallback((name: string, getState: () => unknown) => {
    zustandStores.current[name] = getState;
  }, []);

  // Handle DevTools requests
  const handleRequest = useCallback(
    async (request: DevToolsRequest): Promise<DevToolsResponse> => {
      const { id, type, payload } = request;

      try {
        switch (type) {
          case 'ping': {
            return {
              id,
              success: true,
              data: { status: 'connected', pathname: pathnameRef.current },
            };
          }

          case 'screenshot': {
            if (!viewShotRef.current) {
              return { id, success: false, error: 'ViewShot not ready' };
            }
            try {
              console.log('[DevTools] Capturing screenshot...');
              const result = await viewShotRef.current.capture?.({
                format: 'png',
                quality: 0.9,
              });

              if (!result) {
                return { id, success: false, error: 'Screenshot capture failed' };
              }

              let base64: string;

              // ViewShot returns file path on iOS, need to read and convert
              if (result.startsWith('/') || result.startsWith('file://')) {
                const filePath = result.startsWith('file://')
                  ? result
                  : `file://${result}`;
                base64 = await FileSystem.readAsStringAsync(filePath, {
                  encoding: 'base64',
                });
              } else if (result.startsWith('data:')) {
                const match = result.match(/^data:image\/\w+;base64,(.+)$/);
                base64 = match ? match[1] : result;
              } else {
                base64 = result;
              }

              console.log('[DevTools] Screenshot captured, size:', base64.length);
              return { id, success: true, data: { image: base64, format: 'png' } };
            } catch (err) {
              console.log('[DevTools] Screenshot error:', err);
              return { id, success: false, error: `Screenshot error: ${err}` };
            }
          }

          case 'snapshot': {
            const elements = elementRegistry.getAll();
            const nodes: SnapshotNode[] = await Promise.all(
              elements.map(async (elem) => {
                let bounds = { x: 0, y: 0, width: 0, height: 0 };

                if (elem.ref.current) {
                  const handle = findNodeHandle(elem.ref.current);
                  if (handle) {
                    try {
                      await new Promise<void>((resolve) => {
                        UIManager.measure(
                          handle,
                          (x, y, width, height, pageX, pageY) => {
                            bounds = {
                              x: pageX || 0,
                              y: pageY || 0,
                              width: width || 0,
                              height: height || 0,
                            };
                            resolve();
                          }
                        );
                      });
                    } catch {
                      // Measure failed, use default bounds
                    }
                  }
                }

                return {
                  uid: elem.uid,
                  role: elem.type,
                  name: elem.accessibilityLabel || elem.testID || elem.type,
                  bounds,
                };
              })
            );

            return {
              id,
              success: true,
              data: {
                screen: pathnameRef.current,
                elements: nodes,
                dimensions: Dimensions.get('window'),
              },
            };
          }

          case 'tap': {
            const uid = payload?.uid;
            if (!uid) {
              return { id, success: false, error: 'Missing uid' };
            }
            const elem = elementRegistry.get(uid);
            if (!elem) {
              return { id, success: false, error: `Element ${uid} not found` };
            }
            if (elem.onPress) {
              elem.onPress();
              return { id, success: true, data: { tapped: uid } };
            }
            return { id, success: false, error: 'Element has no onPress handler' };
          }

          case 'fill': {
            const uid = payload?.uid;
            const text = payload?.text;
            if (!uid || text === undefined) {
              return { id, success: false, error: 'Missing uid or text' };
            }
            const elem = elementRegistry.get(uid);
            if (!elem) {
              return { id, success: false, error: `Element ${uid} not found` };
            }
            if (elem.onChangeText) {
              elem.onChangeText(text);
              return { id, success: true, data: { filled: uid, text } };
            }
            return {
              id,
              success: false,
              error: 'Element has no onChangeText handler',
            };
          }

          case 'scroll': {
            const direction = payload?.direction || 'down';
            const scrollable = elementRegistry
              .getAll()
              .find((e) => e.type === 'scrollview');
            if (!scrollable || !scrollable.ref.current) {
              return { id, success: false, error: 'No scrollable element found' };
            }
            const scrollView = scrollable.ref.current as ScrollView;
            const offset = direction === 'up' || direction === 'left' ? -200 : 200;
            if (direction === 'up' || direction === 'down') {
              scrollView.scrollTo?.({ y: offset, animated: true });
            } else {
              scrollView.scrollTo?.({ x: offset, animated: true });
            }
            return { id, success: true, data: { scrolled: direction } };
          }

          case 'navigate': {
            const route = payload?.route;
            if (!route) {
              return { id, success: false, error: 'Missing route' };
            }
            routerRef.current.push(route as any);
            return { id, success: true, data: { navigated: route } };
          }

          case 'logs': {
            const logs = logCapture.getLogs();
            return { id, success: true, data: { logs } };
          }

          case 'state': {
            const storeName = payload?.store;
            if (storeName) {
              const getState = zustandStores.current[storeName];
              if (!getState) {
                return { id, success: false, error: `Store ${storeName} not found` };
              }
              return {
                id,
                success: true,
                data: { store: storeName, state: getState() },
              };
            }
            return {
              id,
              success: true,
              data: { stores: Object.keys(zustandStores.current) },
            };
          }

          default:
            return { id, success: false, error: `Unknown request type: ${type}` };
        }
      } catch (error) {
        return {
          id,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    },
    []
  );

  // Connect to MCP WebSocket server
  const connectToMcp = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const url = getMcpServerUrl(host, port);
    console.log(`[DevTools] Connecting to MCP server at ${url}...`);

    try {
      const ws = new WebSocket(url);

      ws.onopen = () => {
        console.log('[DevTools] Connected to MCP server!');
        setIsConnected(true);

        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      ws.onmessage = async (event) => {
        try {
          const request = JSON.parse(event.data) as DevToolsRequest;
          console.log(`[DevTools] Received request: ${request.type}`);
          const response = await handleRequest(request);
          ws.send(JSON.stringify(response));
        } catch (error) {
          console.error('[DevTools] Error handling message:', error);
        }
      };

      ws.onclose = () => {
        console.log('[DevTools] Disconnected from MCP server');
        setIsConnected(false);
        wsRef.current = null;

        // Attempt to reconnect
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[DevTools] Attempting to reconnect...');
          connectToMcp();
        }, reconnectInterval);
      };

      ws.onerror = () => {
        console.log('[DevTools] WebSocket error - MCP server may not be running');
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('[DevTools] Failed to create WebSocket:', error);

      reconnectTimeoutRef.current = setTimeout(() => {
        connectToMcp();
      }, reconnectInterval);
    }
  }, [host, port, reconnectInterval, handleRequest]);

  // Start DevTools connection
  useEffect(() => {
    if (!enabled) return;

    // Start log capture
    logCapture.start();
    console.log('[DevTools] Started in development mode');
    console.log(`[DevTools] Port: ${port}`);

    // Connect to MCP server
    if (autoConnect) {
      connectToMcp();
    }

    return () => {
      logCapture.stop();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [enabled, autoConnect, connectToMcp, port]);

  // Register element helper
  const registerElement = useCallback(
    (element: Omit<RegisteredElement, 'uid'>) => {
      return elementRegistry.register(element);
    },
    []
  );

  const unregisterElement = useCallback((uid: string) => {
    elementRegistry.unregister(uid);
  }, []);

  // If disabled, just render children
  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <DevToolsContext.Provider
      value={{ registerElement, unregisterElement, registerStore, isConnected }}
    >
      <ViewShot
        ref={viewShotRef}
        options={{ format: 'png', quality: 0.9 }}
        style={{ flex: 1 }}
      >
        {children}
      </ViewShot>
    </DevToolsContext.Provider>
  );
}

export default DevToolsProvider;
