import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { API_HEADERS } from '@rent/shared-config';
import type { DesktopBackendConfig } from '@rent/shared-types';
import type { UserDataDirectories } from '../lifecycle/user-data.js';

export interface BackendManagerOptions {
  userDataDirs: UserDataDirectories;
  isPackaged: boolean;
  resourcesPath?: string;
  backendEntryPath?: string;
  execPath?: string;
  startupTimeoutMs?: number;
}

interface BackendReadyMessage {
  type: 'ready';
  port: number;
}

function isReadyMessage(value: unknown): value is BackendReadyMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    (value as { type: unknown }).type === 'ready' &&
    'port' in value &&
    typeof (value as { port: unknown }).port === 'number' &&
    Number.isInteger((value as { port: number }).port) &&
    (value as { port: number }).port > 0 &&
    (value as { port: number }).port <= 65535
  );
}

export class BackendManager {
  private readonly options: BackendManagerOptions;
  private readonly apiToken: string;
  private child: ChildProcess | null = null;
  private apiBaseUrl: string | null = null;
  private isStopping = false;

  constructor(options: BackendManagerOptions) {
    this.options = options;
    this.apiToken = crypto.randomBytes(32).toString('hex');
  }

  getConfig(): DesktopBackendConfig {
    if (!this.apiBaseUrl) {
      throw new Error('Backend is not ready yet');
    }
    return {
      apiBaseUrl: this.apiBaseUrl,
      apiToken: this.apiToken,
    };
  }

  private resolveEntryPath(): string {
    if (this.options.backendEntryPath) {
      return this.options.backendEntryPath;
    }
    if (this.options.isPackaged) {
      const resources = this.options.resourcesPath ?? process.resourcesPath;
      return path.join(resources, 'backend', 'dist', 'main.js');
    }
    return path.resolve(__dirname, '../../../backend/dist/main.js');
  }

  private resolvePrismaSchemaPath(): string {
    if (this.options.isPackaged) {
      const resources = this.options.resourcesPath ?? process.resourcesPath;
      return path.join(resources, 'prisma', 'schema.prisma');
    }

    for (const startDir of [__dirname, process.cwd()]) {
      let dir = path.resolve(startDir);
      for (let depth = 0; depth < 8; depth += 1) {
        const candidate = path.join(dir, 'prisma', 'schema.prisma');
        if (fs.existsSync(candidate)) {
          return candidate;
        }
        const parent = path.dirname(dir);
        if (parent === dir) {
          break;
        }
        dir = parent;
      }
    }

    return path.resolve(__dirname, '../../../../prisma/schema.prisma');
  }

  async start(): Promise<DesktopBackendConfig> {
    if (this.child && this.apiBaseUrl) {
      return this.getConfig();
    }

    const entryPath = this.resolveEntryPath();
    if (!fs.existsSync(entryPath)) {
      throw new Error(
        `Backend entrypoint not found at ${entryPath}. Build @rent/backend before launching desktop.`,
      );
    }

    this.isStopping = false;
    const execPath = this.options.execPath ?? process.execPath;
    const startupTimeoutMs = this.options.startupTimeoutMs ?? 45_000;
    const normalizedDbPath = this.options.userDataDirs.databaseFile.replace(/\\/g, '/');
    const prismaSchemaPath = this.resolvePrismaSchemaPath();

    const child = spawn(execPath, [entryPath], {
      cwd: path.dirname(entryPath),
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: this.options.isPackaged ? 'production' : 'development',
        PORT: '0',
        API_TOKEN: this.apiToken,
        USER_DATA_PATH: this.options.userDataDirs.root,
        LOG_DIR: this.options.userDataDirs.logs,
        DATABASE_URL: `file:${normalizedDbPath}?connection_limit=1`,
        PRISMA_SCHEMA_PATH: prismaSchemaPath,
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });

    this.child = child;
    const stderrLines: string[] = [];

    child.stdout?.on('data', (chunk: Buffer) => {
      process.stdout.write(`[backend] ${chunk.toString()}`);
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderrLines.push(text);
      if (stderrLines.length > 20) {
        stderrLines.shift();
      }
      process.stderr.write(`[backend:err] ${text}`);
    });

    try {
      const boundPort = await new Promise<number>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Backend failed to become ready within ${startupTimeoutMs}ms`));
        }, startupTimeoutMs);

        const cleanupListeners = () => {
          clearTimeout(timer);
          child.off('message', onMessage);
          child.off('error', onError);
          child.off('exit', onExit);
        };

        const onMessage = (message: unknown) => {
          if (isReadyMessage(message)) {
            cleanupListeners();
            resolve(message.port);
          }
        };

        const onError = (error: Error) => {
          cleanupListeners();
          reject(error);
        };

        const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
          cleanupListeners();
          const details = stderrLines.join('').trim();
          reject(
            new Error(
              `Backend exited before becoming ready (code=${String(code)}, signal=${String(signal)})${details ? `: ${details}` : ''}`,
            ),
          );
        };

        child.on('message', onMessage);
        child.on('error', onError);
        child.on('exit', onExit);
      });

      const baseUrl = `http://127.0.0.1:${boundPort}`;
      const healthRes = await fetch(`${baseUrl}/health`, {
        headers: { [API_HEADERS.appToken]: this.apiToken },
      });

      if (!healthRes.ok) {
        throw new Error(`Backend health verification failed with HTTP ${healthRes.status}`);
      }

      this.apiBaseUrl = baseUrl;

      child.on('exit', (code, signal) => {
        this.child = null;
        this.apiBaseUrl = null;
        if (!this.isStopping) {
          console.error(`Backend process exited unexpectedly (code=${code}, signal=${signal})`);
        }
      });

      return this.getConfig();
    } catch (error) {
      await this.stop().catch(() => {});
      throw error;
    }
  }

  async stop(): Promise<void> {
    const child = this.child;
    if (!child) {
      return;
    }

    this.isStopping = true;
    this.apiBaseUrl = null;

    if (child.exitCode !== null || child.signalCode !== null) {
      this.child = null;
      return;
    }

    const waitForExit = (timeoutMs: number): Promise<boolean> =>
      new Promise((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          resolve(true);
          return;
        }
        const timer = setTimeout(() => {
          child.off('exit', onExit);
          resolve(false);
        }, timeoutMs);
        const onExit = () => {
          clearTimeout(timer);
          resolve(true);
        };
        child.once('exit', onExit);
      });

    try {
      if (child.connected) {
        child.send({ type: 'shutdown' });
      }
    } catch {
      // Ignore IPC send errors if channel closed
    }

    const exitedGracefully = await waitForExit(4_000);
    if (!exitedGracefully) {
      child.kill('SIGTERM');
      const exitedAfterTerm = await waitForExit(1_500);
      if (!exitedAfterTerm) {
        if (process.platform === 'win32' && child.pid) {
          try {
            spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
          } catch {
            // Ignore taskkill errors if process already exited
          }
        }
        child.kill('SIGKILL');
        await waitForExit(1_000);
      }
    }

    this.child = null;
  }
}
