/**
 * Console log capture utility
 *
 * Captures console.log/warn/error calls for remote debugging.
 */

import { LogEntry } from './types';

const MAX_LOGS = 100;

class LogCapture {
  private logs: LogEntry[] = [];
  private originalConsole: {
    log: typeof console.log;
    warn: typeof console.warn;
    error: typeof console.error;
    info: typeof console.info;
    debug: typeof console.debug;
  } | null = null;
  private started = false;

  start(): void {
    if (this.started) return;

    this.originalConsole = {
      log: console.log,
      warn: console.warn,
      error: console.error,
      info: console.info,
      debug: console.debug,
    };

    const capture = (level: LogEntry['level']) => {
      return (...args: unknown[]) => {
        // Call original
        this.originalConsole?.[level]?.(...args);

        // Capture for remote debugging
        const message = args
          .map((arg) => {
            if (typeof arg === 'string') return arg;
            try {
              return JSON.stringify(arg);
            } catch {
              return String(arg);
            }
          })
          .join(' ');

        this.logs.push({
          level,
          message,
          timestamp: Date.now(),
        });

        // Trim old logs
        if (this.logs.length > MAX_LOGS) {
          this.logs = this.logs.slice(-MAX_LOGS);
        }
      };
    };

    console.log = capture('log');
    console.warn = capture('warn');
    console.error = capture('error');
    console.info = capture('info');
    console.debug = capture('debug');

    this.started = true;
  }

  stop(): void {
    if (!this.started || !this.originalConsole) return;

    console.log = this.originalConsole.log;
    console.warn = this.originalConsole.warn;
    console.error = this.originalConsole.error;
    console.info = this.originalConsole.info;
    console.debug = this.originalConsole.debug;

    this.originalConsole = null;
    this.started = false;
  }

  getLogs(): LogEntry[] {
    return [...this.logs];
  }

  clear(): void {
    this.logs = [];
  }
}

export const logCapture = new LogCapture();
