export type IntegrationDelivery = { delivered: boolean; reason?: string };

export type IntegrationAdapter = {
  type: "slack" | "discord" | "github" | "linear" | "jira" | "webhook" | "email";
  sendApprovalEscalation(input: {
    workspaceId: string;
    approvalRequestId: string;
    title: string;
    reason?: string;
  }): Promise<IntegrationDelivery>;
};

function stub(type: IntegrationAdapter["type"]): IntegrationAdapter {
  return {
    type,
    async sendApprovalEscalation() {
      return { delivered: false, reason: `${type} integration is stubbed in the MVP` };
    }
  };
}

export const integrationAdapters: Record<IntegrationAdapter["type"], IntegrationAdapter> = {
  slack: stub("slack"),
  discord: stub("discord"),
  github: stub("github"),
  linear: stub("linear"),
  jira: stub("jira"),
  webhook: stub("webhook"),
  email: stub("email")
};
