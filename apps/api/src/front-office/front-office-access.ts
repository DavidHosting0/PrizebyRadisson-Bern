import { PermissionCode, UserRole } from '@prisma/client';

/** Backup board and EMMA-update list: outage, admin, or the Front Office permission. */
export function canAccessFrontOffice(
  user: { role: UserRole; effectivePermissions?: PermissionCode[] },
  backupActive: boolean,
): boolean {
  if (user.role === UserRole.ADMIN) return true;
  const perms = user.effectivePermissions ?? [];
  if (perms.includes(PermissionCode.FRONT_OFFICE_READ)) return true;
  return backupActive && perms.includes(PermissionCode.RESERVATIONS_READ);
}
