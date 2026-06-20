import Fastify from "fastify";

const API_BASE_URL = process.env.AGENTDOCK_API_URL ?? "http://localhost:4000";
const MCP_PORT = Number(process.env.MCP_PORT ?? 4010);

const tools = [
  "getWorkspaceContext",
  "createTask",
  "updateTaskStatus",
  "replyToTask",
  "requestApproval",
  "getApprovalDecision",
  "reportProgress",
  "addArtifact",
  "getNextTask",
  "logEvent"
];

const toolDescriptions: Record<string, string> = {
  getWorkspaceContext: "Return workspace, agent, enabled policies, active tasks, and pending approvals.",
  createTask: "Create a durable task for a human or agent, optionally with artifacts.",
  updateTaskStatus: "Update a task state inside the authenticated agent workspace.",
  replyToTask: "Add an agent reply to a task and optionally attach artifacts.",
  requestApproval: "Evaluate policy and create a pending human approval when required.",
  getApprovalDecision: "Poll the durable decision for an approval request.",
  reportProgress: "Record progress as an audit event and optional task message.",
  addArtifact: "Attach a plan, diff, log, screenshot, test result, document, or other artifact.",
  getNextTask: "Return the next unstarted/ongoing task assigned to this agent.",
  logEvent: "Write a custom append-only audit event for this agent."
};

function basicInputSchema(tool: string) {
  if (tool === "getWorkspaceContext" || tool === "getNextTask") return { type: "object", properties: {} };
  return { type: "object", additionalProperties: true };
}

export async function createMcpProxyServer() {
  const app = Fastify({ logger: true });
  app.get("/health", async () => ({ ok: true, service: "agentdock-mcp-server" }));

  app.get("/sse", async (_request, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    reply.raw.write(`event: tools\ndata: ${JSON.stringify({ tools })}\n\n`);
  });

  app.post("/mcp", async (request, reply) => {
    const body = request.body as { jsonrpc?: string; id?: string | number; method?: string; params?: any };
    const id = body?.id ?? null;
    const respond = (result: unknown) => ({ jsonrpc: "2.0", id, result });
    const fail = (code: number, message: string) => reply.send({ jsonrpc: "2.0", id, error: { code, message } });

    if (body.method === "initialize") {
      return respond({
        protocolVersion: "2024-11-05",
        serverInfo: { name: "AgentDock MCP Server", version: "0.1.0" },
        capabilities: { tools: {} }
      });
    }

    if (body.method === "tools/list") {
      return respond({
        tools: tools.map((name) => ({
          name,
          description: toolDescriptions[name],
          inputSchema: basicInputSchema(name)
        }))
      });
    }

    if (body.method === "tools/call") {
      const name = body.params?.name as string | undefined;
      if (!name || !tools.includes(name)) return fail(-32602, "Unknown tool");
      const bearer = request.headers.authorization;
      if (!bearer) return fail(-32001, "Authorization: Bearer <agent-token> is required");
      const response = await fetch(`${API_BASE_URL}/agent/tools/${name}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: bearer },
        body: JSON.stringify(body.params?.arguments ?? {})
      });
      const json = await response.json();
      if (!response.ok) return fail(-32000, json.error ?? "AgentDock API call failed");
      return respond({ content: [{ type: "text", text: JSON.stringify(json, null, 2) }], structuredContent: json });
    }

    return fail(-32601, "Method not found");
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = await createMcpProxyServer();
  await app.listen({ port: MCP_PORT, host: "0.0.0.0" });
}
