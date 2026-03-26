import { createServer } from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import type { CanvasLayout, CanvasEvent } from "@mini-openclaw/plugin-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type CanvasServerOptions = {
  port?: number;
  /** Called when a browser event arrives */
  onEvent?: (event: CanvasEvent) => void;
};

export type CanvasServer = {
  start(): Promise<void>;
  stop(): Promise<void>;
  port: number;
  /** Push a layout update to all connected browsers for a session */
  broadcast(sessionKey: string, layout: CanvasLayout): void;
};

export function createCanvasServer(opts: CanvasServerOptions = {}): CanvasServer {
  const port = opts.port ?? 18801;
  const clients = new Map<WebSocket, string>(); // ws → sessionKey

  const httpServer = createServer((req, res) => {
    if (req.url === "/" || req.url === "/index.html") {
      const htmlPath = path.join(__dirname, "..", "static", "index.html");
      if (fs.existsSync(htmlPath)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fs.readFileSync(htmlPath, "utf8"));
      } else {
        // Serve built-in minimal canvas HTML
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(getBuiltinHtml(port));
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on("connection", (ws: WebSocket) => {
    ws.on("message", (raw: RawData) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: "register" | "event";
          sessionKey?: string;
          event?: CanvasEvent;
        };

        if (msg.type === "register" && msg.sessionKey) {
          clients.set(ws, msg.sessionKey);
          // Acknowledge
          ws.send(JSON.stringify({ type: "registered", sessionKey: msg.sessionKey }));
        } else if (msg.type === "event" && msg.event) {
          opts.onEvent?.(msg.event);
        }
      } catch {
        // ignore malformed messages
      }
    });

    ws.on("close", () => {
      clients.delete(ws);
    });

    ws.on("error", () => {
      clients.delete(ws);
    });
  });

  return {
    port,

    start() {
      return new Promise<void>((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, "127.0.0.1", () => {
          httpServer.removeListener("error", reject);
          resolve();
        });
      });
    },

    stop() {
      return new Promise<void>((resolve) => {
        wss.close(() => {
          httpServer.close(() => resolve());
        });
      });
    },

    broadcast(sessionKey, layout) {
      const msg = JSON.stringify({ type: "layout", sessionKey, layout });
      for (const [ws, sk] of clients) {
        if (sk === sessionKey && ws.readyState === WebSocket.OPEN) {
          ws.send(msg);
        }
      }
    },
  };
}

// ─── Built-in minimal canvas HTML ────────────────────────────────────────────

function getBuiltinHtml(wsPort: number): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mini OpenClaw Canvas</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 20px; background: #0f0f0f; color: #e0e0e0; }
    #canvas { max-width: 800px; margin: 0 auto; }
    .widget { margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: #1a1a1a; border: 1px solid #333; }
    .widget-text { color: #e0e0e0; }
    .widget-markdown { white-space: pre-wrap; color: #c0c0c0; }
    .widget-button button { background: #3a6df0; color: #fff; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 14px; }
    .widget-button button:hover { background: #2a5ce0; }
    .widget-input input { background: #262626; border: 1px solid #444; color: #e0e0e0; padding: 6px 10px; border-radius: 4px; width: 100%; box-sizing: border-box; }
    .widget-divider { border-top: 1px solid #333; padding: 0; background: transparent; border: none; }
    #status { position: fixed; top: 10px; right: 14px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div id="status">Connecting...</div>
  <div id="canvas"><p style="color:#555">Waiting for layout...</p></div>
  <script>
    const sessionKey = new URLSearchParams(location.search).get('session') || 'default';
    const ws = new WebSocket('ws://127.0.0.1:${wsPort}');
    const status = document.getElementById('status');
    const canvas = document.getElementById('canvas');

    ws.onopen = () => {
      status.textContent = 'Connected';
      ws.send(JSON.stringify({ type: 'register', sessionKey }));
    };
    ws.onclose = () => { status.textContent = 'Disconnected'; };
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'layout') renderLayout(msg.layout);
      } catch {}
    };

    function renderLayout(layout) {
      canvas.innerHTML = '';
      for (const widget of layout.widgets || []) {
        canvas.appendChild(renderWidget(widget));
      }
    }

    function renderWidget(w) {
      const div = document.createElement('div');
      div.className = 'widget widget-' + w.kind;
      div.dataset.id = w.id;
      switch (w.kind) {
        case 'text': div.textContent = w.label || w.value || ''; break;
        case 'markdown': div.textContent = w.value || ''; break;
        case 'button': {
          const btn = document.createElement('button');
          btn.textContent = w.label || 'Click';
          btn.onclick = () => ws.send(JSON.stringify({ type: 'event', event: { widgetId: w.id, eventType: 'click', sessionKey } }));
          div.appendChild(btn);
          break;
        }
        case 'input': {
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.placeholder = w.label || '';
          inp.value = w.value || '';
          inp.onchange = () => ws.send(JSON.stringify({ type: 'event', event: { widgetId: w.id, eventType: 'input', value: inp.value, sessionKey } }));
          div.appendChild(inp);
          break;
        }
        case 'divider': break;
        case 'group':
          for (const child of w.children || []) div.appendChild(renderWidget(child));
          break;
        default: div.textContent = JSON.stringify(w);
      }
      return div;
    }
  </script>
</body>
</html>`;
}
