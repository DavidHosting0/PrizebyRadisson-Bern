import type { PermissionCode, User } from '@prisma/client';
import type { PermissionsService } from '../permissions/permissions.service';

/** What `hasChatPermission` needs to know about a person. */
export const chatPermissionInclude = {
  permissionGrants: { select: { permission: true } },
  roleAssignments: {
    include: {
      role: { include: { permissions: { select: { permission: true } } } },
    },
  },
} as const;

export type ChatPermissionUser = {
  role: User['role'];
  titlePrefix: User['titlePrefix'];
  permissionGrants: { permission: PermissionCode }[];
  roleAssignments: { role: { permissions: { permission: PermissionCode }[] } }[];
};

/** For people other than the signed-in one: the same rule as the guard of the routes. */
export function hasChatPermission(
  permissions: PermissionsService,
  user: ChatPermissionUser,
  code: PermissionCode,
): boolean {
  const grants = user.permissionGrants.map((g) => g.permission);
  const rolePerms = [...new Set(user.roleAssignments.flatMap((a) => a.role.permissions.map((p) => p.permission)))];
  return permissions.has(permissions.effectiveFor(user.role, user.titlePrefix, grants, rolePerms), code);
}
