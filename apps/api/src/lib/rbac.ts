import type { FastifyInstance } from "fastify";
import type { MembershipRole } from "@agentdock/shared";

const roleRank: Record<MembershipRole, number> = {
  viewer: 1,
  operator: 2,
  reviewer: 3,
  admin: 4,
  owner: 5
};

export type WorkspaceAction = "view" | "operate" | "review" | "admin" | "owner";

const actionRank: Record<WorkspaceAction, number> = {
  view: 1,
  operate: 2,
  review: 3,
  admin: 4,
  owner: 5
};

export function hasMinimumRole(role: MembershipRole, action: WorkspaceAction): boolean {
  return roleRank[role] >= actionRank[action];
}

export function canReviewApproval(role: MembershipRole): boolean {
  return role === "owner" || role === "admin" || role === "reviewer";
}

export async function getOrganizationRole(app: FastifyInstance, userId: string, organizationId: string): Promise<MembershipRole | null> {
  const membership = await app.prisma.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId } }
  });
  return (membership?.role as MembershipRole | undefined) ?? null;
}

export async function getWorkspaceRole(app: FastifyInstance, userId: string, workspaceId: string): Promise<MembershipRole | null> {
  const workspace = await app.prisma.workspace.findUnique({ where: { id: workspaceId }, select: { organizationId: true } });
  if (!workspace) return null;
  return getOrganizationRole(app, userId, workspace.organizationId);
}

export async function assertOrganizationRole(
  app: FastifyInstance,
  userId: string,
  organizationId: string,
  action: WorkspaceAction
): Promise<MembershipRole> {
  const role = await getOrganizationRole(app, userId, organizationId);
  if (!role || !hasMinimumRole(role, action)) throw app.httpErrors.forbidden("Insufficient organization role");
  return role;
}

export async function assertWorkspaceRole(
  app: FastifyInstance,
  userId: string,
  workspaceId: string,
  action: WorkspaceAction
): Promise<MembershipRole> {
  const role = await getWorkspaceRole(app, userId, workspaceId);
  if (!role || !hasMinimumRole(role, action)) throw app.httpErrors.forbidden("Insufficient workspace role");
  return role;
}
