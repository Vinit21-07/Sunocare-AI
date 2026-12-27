export interface WsMessage {
  type: string;
  seq?: number;
  [key: string]: unknown;
}

export interface ConsultationSocketOptions {
  wsUrl: string;
  onMessage?: (msg: WsMessage) => void;
  onFallbackToHttp?: () => void;
  heartbeatMs?: number;
  maxReconnectAttempts?: number;
}

/**
 * Reconnecting WebSocket client with heartbeat, sequence deduplication,
 * exponential backoff + jitter, and automatic HTTP polling fallback.
 */
export class ConsultationSocketClient {
  private ws: WebSocket | null = null;
  private lastSeq = 0;
  private reconnectAttempts = 0;
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;
  private readonly heartbeatMs: number;
  private readonly maxReconnectAttempts: number;

  constructor(private readonly options: ConsultationSocketOptions) {
    this.heartbeatMs = options.heartbeatMs ?? 25_000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 4;
  }

  connect(): void {
    if (this.closedByUser || typeof WebSocket === "undefined") {
      this.options.onFallbackToHttp?.();
      return;
    }

    try {
      this.ws = new WebSocket(this.options.wsUrl);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.startHeartbeat();
    };

    this.ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as WsMessage;
        if (typeof parsed.seq === "number") {
          if (parsed.seq <= this.lastSeq) return;
          this.lastSeq = parsed.seq;
        }
        this.options.onMessage?.(parsed);
      } catch {
        // Ignore malformed server frames
      }
    };

    this.ws.onclose = () => {
      this.stopHeartbeat();
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  sendPing(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "ping" }));
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    this.stopHeartbeat();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.sendPing();
    }, this.heartbeatMs);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.options.onFallbackToHttp?.();
      return;
    }
    const baseDelay = Math.min(30_000, 1000 * 2 ** this.reconnectAttempts);
    const jitter = Math.floor(Math.random() * 400);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, baseDelay + jitter);
  }
}
