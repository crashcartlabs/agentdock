import type { FastifyInstance } from "fastify";
import { DEFAULT_POLICY_RULES, PolicyRulesSchema, evaluatePolicy, type PolicyInput } from "@agentdock/shared";

export async function evaluateWorkspacePolicy(app: FastifyInstance, workspaceId: string, input: Omit<PolicyInput, "workspaceRiskProfile">) {
  const workspace = await app.prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: { policies: { where: { enabled: true } } }
  });
  if (!workspace) throw app.httpErrors.notFound("Workspace not found");
  const policies = workspace.policies
    .map((policy) => PolicyRulesSchema.safeParse(policy.rulesJson))
    .filter((result) => result.success)
    .map((result) => (result.success ? result.data : { rules: [] }));

  return evaluatePolicy(
    {
      ...input,
      workspaceRiskProfile: workspace.riskProfile
    },
    policies.length ? policies : [{ rules: DEFAULT_POLICY_RULES }]
  );
}
