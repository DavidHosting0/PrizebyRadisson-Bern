export type DailyCleaningPlanStatus = 'DRAFT' | 'SAVED';
export type DailyCleaningTaskKind = 'ROOM' | 'PUBLIC_AREA';
export type DailyCleaningWorkType = 'DIRTY' | 'RESTANT' | 'PUBLIC';
export type DailyCleaningTaskSource = 'AUTO' | 'MANUAL';
export type DailyCleaningCompletionReason = 'CLEANED' | 'NO_CLEANING_REQUESTED';
export type PublicAreaKind = 'corridor' | 'glass' | 'elevator' | 'staff' | 'custom';

export type DailyCleaningAssignee = {
  id: string;
  name: string;
  titlePrefix: string;
  role: string;
  isLateShift: boolean;
  lateShiftSource: 'auto' | 'override' | 'none';
  /** Room plan: has the supervisor role but works as a cleaner. */
  plannedAsCleaner?: boolean;
  /** Room plan, this day only: departures more (or fewer, below zero) than usual. */
  roomDelta?: number;
  /** Room plan, this day only: gets rooms on these floors first. */
  floors?: number[];
};

export type DailyCleaningTaskDto = {
  id: string;
  kind: DailyCleaningTaskKind;
  workType: DailyCleaningWorkType;
  roomId: string | null;
  roomNumber: string | null;
  floor: number | null;
  publicAreaId: string | null;
  publicAreaName: string | null;
  publicAreaKind: PublicAreaKind | null;
  assigneeUserId: string | null;
  pinned: boolean;
  source: DailyCleaningTaskSource;
  overdueDays: number | null;
  completedAt: string | null;
  completionReason?: DailyCleaningCompletionReason | null;
  /** Room tasks only: someone is cleaning the room, or it is clean; it is not handed out again. */
  isStarted?: boolean;
  /** RESTANT only: thorough clean, due every 5 nights in house. */
  isExtensiveRestant?: boolean;
  /** Departure today from EMMA occupancy (room tasks only). */
  isDepartureToday?: boolean;
  /** Guest has checked out (or OCO done) — relevant when isDepartureToday. */
  guestCheckedOut?: boolean;
};

export type DailyCleaningSummary = {
  housekeeperId: string;
  roomCount: number;
  restantCount: number;
  publicCount: number;
  floors: number[];
};

export type DailyCleaningWorkPreview = {
  dirtyRoomCount: number;
  restantCount: number;
  publicCount: number;
};

/** Room held for a later day (supervisor skip) — not in today's auto-assign pool. */
export type DeferredRoomDto = {
  roomId: string;
  roomNumber: string;
  floor: number | null;
  deferredUntil: string;
  firstDeferredOn: string;
  overdueDays: number;
};

export type DailyCleaningPlanResponse = {
  date: string;
  status: DailyCleaningPlanStatus;
  savedAt: string | null;
  suggested: boolean;
  warnings: string[];
  /** Resolved crew for balancing / board (persisted DailyWorkingStaff or shift default). */
  workingToday: DailyCleaningAssignee[];
  /** Alias of workingToday — used by balancer and older clients. */
  eligibleCleaners: DailyCleaningAssignee[];
  /** Cleaners with overlapping shifts today (preselect hint). */
  onShiftCleaners: DailyCleaningAssignee[];
  /** Active CLEANER housekeepers + housekeeping supervisors (working-today pool). */
  allCleaners: DailyCleaningAssignee[];
  /** Same pool as allCleaners — used for restant / public pickers. */
  manualAssignees: DailyCleaningAssignee[];
  /** Housekeeping staff eligible to inspect (CLEANER + supervisors; excludes HTC). */
  inspectorCandidates: DailyCleaningAssignee[];
  /** Who is on inspection duty for this date. */
  inspectorsToday: DailyCleaningAssignee[];
  /** Open work counts for the auto-assign preview. */
  workPreview: DailyCleaningWorkPreview;
  /** Rooms left for tomorrow (excluded from today's assign / auto-assign). */
  deferredRooms: DeferredRoomDto[];
  tasks: DailyCleaningTaskDto[];
  summaries: DailyCleaningSummary[];
};

/** What the supervisor sets for one person, for one day only. */
export type CrewDayRule = {
  userId: string;
  /** Departures more (or fewer, below zero) than usual. */
  roomDelta?: number;
  /** Rooms on these floors first; empty = any floor. */
  floors?: number[];
};

/** Options chosen in the board auto-assign setup dialog. */
export type AutoAssignRunOptions = {
  date?: string;
  /** Who is on the cleaning crew today (overrides shift-only eligibility). */
  workingTodayUserIds?: string[];
  /** Who cleans restant rooms today (one or more; split evenly). Empty / omitted = auto-pick. */
  restantAssigneeUserIds?: string[];
  /** @deprecated Prefer restantAssigneeUserIds */
  restantAssigneeUserId?: string | null;
  /** User ids marked as late shift (fewer rooms). */
  lateShiftUserIds?: string[];
  /** Who gets public-area cleaning today. */
  publicAssigneeUserIds?: string[];
  /** Who inspects cleaned rooms today (CLEANER + supervisors; not HTC). */
  inspectorUserIds?: string[];
  /** Rules for single people, for this day only. */
  dayRules?: CrewDayRule[];
  /** Optional exact dirty-room counts per user (supervisor override in preview). */
  dirtyRoomTargets?: Array<{ userId: string; count: number }>;
  /** Optional exact dirty-room placements (drag/move in the setup dialog). */
  dirtyRoomAssignments?: Array<{ roomId: string; userId: string }>;
  /** Optional exact public-area placements from the paint UI. */
  publicAreaAssignments?: Array<{ publicAreaId: string; userId: string }>;
};

export type AutoAssignPreviewRoom = {
  roomId: string;
  roomNumber: string;
  floor: number | null;
  isDepartureToday: boolean;
  guestCheckedOut: boolean;
};

export type AutoAssignPreviewPerson = {
  userId: string;
  name: string;
  isLateShift: boolean;
  dirtyRoomCount: number;
  restantCount: number;
  publicCount: number;
  rooms: AutoAssignPreviewRoom[];
};

export type AutoAssignPreviewResponse = {
  date: string;
  dirtyRoomTotal: number;
  people: AutoAssignPreviewPerson[];
  /** The suggestion itself: every departure and stayover room with its person. */
  roomAssignments: Array<{ roomId: string; userId: string }>;
};

export type DailyInspectionTaskStatus = 'PENDING' | 'CLAIMED' | 'DONE' | 'CANCELLED';

export type InspectionQueueTaskDto = {
  id: string;
  date: string;
  roomId: string;
  roomNumber: string;
  floor: number | null;
  status: DailyInspectionTaskStatus;
  claimedByUserId: string | null;
  claimedByName: string | null;
  claimedAt: string | null;
  createdAt: string;
};

export type InspectionQueueResponse = {
  date: string;
  onDuty: boolean;
  duties: Array<{ id: string; name: string; titlePrefix: string }>;
  tasks: InspectionQueueTaskDto[];
};

export type PublicAreaDto = {
  id: string;
  key: string;
  name: string;
  floor: number | null;
  kind: PublicAreaKind;
  frequencyDays: number;
  timesPerDay: number;
  /** Minutes for one time; null when unknown. */
  durationMinutes: number | null;
  lastCompletedOn: string | null;
  isActive: boolean;
  isDueToday: boolean;
};

export type MyDailyTaskDto = {
  id: string;
  kind: DailyCleaningTaskKind;
  workType: DailyCleaningWorkType;
  roomId: string | null;
  roomNumber: string | null;
  floor: number | null;
  publicAreaId: string | null;
  publicAreaName: string | null;
  overdueDays: number | null;
  completedAt: string | null;
  completionReason?: DailyCleaningCompletionReason | null;
  /** Departure today from EMMA occupancy (room tasks only). */
  isDepartureToday?: boolean;
  /** Guest has checked out (or OCO done) — relevant when isDepartureToday. */
  guestCheckedOut?: boolean;
  guestName?: string | null;
  /** RESTANT only: thorough clean, due every 5 nights in house. */
  isExtensiveRestant?: boolean;
};
