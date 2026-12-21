import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export interface McpToolTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  durationMs: number;
}

export class McpUserClient {
  private baseUrl: string;
  private token: string;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl;
    this.token = token;
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolTrace> {
    const start = Date.now();
    const client = new Client({ name: 'twiggy-genie-agent', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${this.baseUrl}/mcp`), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      },
    });

    try {
      await client.connect(transport);
      const res = await client.callTool({ name, arguments: args });
      const textContent = Array.isArray(res.content)
        ? res.content.find((c: { type: string }) => c.type === 'text')
        : undefined;
      let parsed: unknown = res.structuredContent ?? null;
      if (!parsed && textContent && 'text' in textContent) {
        try {
          parsed = JSON.parse(String(textContent.text));
        } catch {
          parsed = textContent.text;
        }
      }
      return {
        id: `tc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        args,
        result: parsed,
        isError: Boolean(res.isError),
        durationMs: Date.now() - start,
      };
    } finally {
      await transport.close().catch(() => {});
      await client.close().catch(() => {});
    }
  }

  async listTools() {
    const client = new Client({ name: 'twiggy-genie-agent', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${this.baseUrl}/mcp`), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      },
    });
    try {
      await client.connect(transport);
      const res = await client.listTools();
      return res.tools;
    } finally {
      await transport.close().catch(() => {});
      await client.close().catch(() => {});
    }
  }
}
