/**
 * Who may see a printed guide. Admin accounts see every guide. A guide an admin has not
 * changed follows the default: guides for admins (topic "admin" or audience "Admins")
 * are hidden from everyone else, all other guides are open to everyone who may read guides.
 */

export type GuideAccessRule = {
  /** Everyone who may read guides sees the guide, including roles created later. */
  everyone: boolean;
  /** Roles that see the guide when `everyone` is false. */
  roleIds: string[];
};

export type GuideAccessViewer = {
  isAdmin: boolean;
  roleIds: string[];
};

type GuideMeta = { topic: string; audience: string | null };

/** Guides written for admins: hidden from other users unless an admin opens them up. */
export function isAdminGuide(doc: GuideMeta): boolean {
  return doc.topic === 'admin' || /^admins?$/i.test((doc.audience ?? '').trim());
}

export function defaultGuideAccess(doc: GuideMeta): GuideAccessRule {
  return { everyone: !isAdminGuide(doc), roleIds: [] };
}

export function canSeeGuide(rule: GuideAccessRule, viewer: GuideAccessViewer): boolean {
  if (viewer.isAdmin || rule.everyone) return true;
  return rule.roleIds.some((id) => viewer.roleIds.includes(id));
}

/** Sorted, unique role ids; drops the list when everyone sees the guide anyway. */
export function normalizeGuideAccess(rule: GuideAccessRule): GuideAccessRule {
  return {
    everyone: rule.everyone,
    roleIds: rule.everyone ? [] : Array.from(new Set(rule.roleIds)).sort(),
  };
}

export function sameGuideAccess(a: GuideAccessRule, b: GuideAccessRule): boolean {
  const x = normalizeGuideAccess(a);
  const y = normalizeGuideAccess(b);
  return x.everyone === y.everyone && x.roleIds.join(',') === y.roleIds.join(',');
}
