export type ActivityLogRow = {
  id: string;
  createdAt: string;
  action: string;
  label: string;
  summary: string | null;
  targetLabel: string | null;
  area: string | null;
  importance: 'IMPORTANT' | 'NORMAL' | 'TECHNICAL';
  kind: 'CHANGE' | 'VIEW';
  source: 'USER' | 'SYSTEM';
  device: string | null;
  sessionId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  method: string;
  path: string;
  resourceType: string | null;
  resourceId: string | null;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  metadata: { body?: unknown; params?: unknown } | Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  durationMs: number | null;
};

export type ActivityListResponse = {
  items: ActivityLogRow[];
  nextCursor: string | null;
  hasMore: boolean;
};

export type ActivityOptions = {
  areas: { code: string; label: string }[];
};

export type Person = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  avatarUrl: string | null;
  lastSeenAt: string | null;
  online: boolean;
};

export type SessionView = {
  id: string;
  startedAt: string;
  lastSeenAt: string;
  endedAt: string | null;
  endReason: 'LOGOUT' | 'EXPIRED' | 'ENDED_BY_ADMIN' | null;
  device: string | null;
  ipAddress: string | null;
  active: boolean;
  online: boolean;
};

export type PersonSessions = {
  user: { id: string; name: string; email: string };
  online: boolean;
  firstStartedAt: string;
  lastSeenAt: string;
  sessions: SessionView[];
};

export type SessionsOverview = { now: string; people: PersonSessions[] };

export type LoginAlert = {
  email: string;
  failed: number;
  mostInWindow: number;
  suspicious: boolean;
  firstAt: string;
  lastAt: string;
  ipAddresses: string[];
  reasons: string[];
};

/** Filters of the timeline; all optional. Days are Zurich days ("YYYY-MM-DD"). */
export type TimelineFilter = {
  fromDay?: string;
  toDay?: string;
  actorUserId?: string;
  area?: string;
  excludeArea?: string;
  importance?: 'IMPORTANT' | 'NORMAL' | 'TECHNICAL';
  kind?: 'CHANGE' | 'VIEW';
  onlyFailed?: boolean;
  includeTechnical?: boolean;
  search?: string;
};
