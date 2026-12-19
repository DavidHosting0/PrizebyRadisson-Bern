import type { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import type { PermissionsService } from '../permissions/permissions.service';

/** What a user row needs so that its effective permissions can be worked out. */
export const AUTHENTICATED_USER_INCLUDE = {
  permissionGrants: { select: { permission: true } },
  roleAssignments: {
    include: { role: { include: { permissions: { select: { permission: true } } } } },
  },
} satisfies Prisma.UserInclude;

export type AuthenticatedUserRow = Prisma.UserGetPayload<{ include: typeof AUTHENTICATED_USER_INCLUDE }>;

/** Same rules for HTTP requests (JwtStrategy) and the live connection (RealtimeGateway). */
export function toAuthenticatedUser(
  user: AuthenticatedUserRow,
  permissions: PermissionsService,
  sessionId?: string,
): AuthenticatedUser {
  const grants = user.permissionGrants.map((g) => g.permission);
  const rolePerms = Array.from(
    new Set(user.roleAssignments.flatMap((a) => a.role.permissions.map((p) => p.permission))),
  );
  const effectivePermissions = permissions.effectiveFor(user.role, user.titlePrefix, grants, rolePerms);
  return { ...user, effectivePermissions, sessionId };
}
