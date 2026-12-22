import type { ServerMsg } from "./protocol";

export const serverUrl = (address: string, port: number) => {
  const host = address.includes(":") && !address.startsWith("[") ? `[${address}]` : address;
  return `ws://${host}:${port}/ws`;
};

/** trims float noise from snapshots to keep messages small */
const compact = (_key: string, v: unknown) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);

export class Connection {
  onMessage: (m: ServerMsg) => void = () => {};
  onClose: () => void = () => {};

  private constructor(private ws: WebSocket) {
    ws.onmessage = (e) => {
      try {
        this.onMessage(JSON.parse(String(e.data)) as ServerMsg);
      } catch (err) {
        console.error(err);
      }
    };
    ws.onclose = () => this.onClose();
  }

  static open(url: string, timeout = 5000): Promise<Connection> {
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        reject(err);
        return;
      }
      const timer = window.setTimeout(() => {
        ws.close();
        reject(new Error("timeout"));
      }, timeout);
      ws.onopen = () => {
        window.clearTimeout(timer);
        resolve(new Connection(ws));
      };
      ws.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("connection failed"));
      };
    });
  }

  send(message: unknown) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message, compact));
  }

  close() {
    this.onClose = () => {};
    this.onMessage = () => {};
    this.ws.close();
  }
}
