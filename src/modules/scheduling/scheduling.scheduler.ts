import type { AvailabilityStatus, DayOfWeek } from "@prisma/client";
import { DAILY_PERIOD_COUNT, SCHEDULE_DAYS } from "./scheduling.grid";

export interface SchedulerBlock {
  id: string;
  label?: string;
  classroomId: string;
  courseId: string;
  teacherIds: string[];
  roomId?: string | null;
  hours: number;
  groupKey?: string;
  preferredDays?: DayOfWeek[];
}

export interface PlacedSlot {
  blockId: string;
  classroomId: string;
  courseId: string;
  teacherIds: string[];
  roomId?: string | null;
  dayOfWeek: DayOfWeek;
  period: number;
  /** Course id shared by blocks so pinned slots also reserve their day. */
  groupKey?: string;
}

export type UnplacedReason =
  | "INSUFFICIENT_TEACHER_AVAILABILITY"
  | "NO_CONTIGUOUS_FREE_SLOT"
  | "INVALID_BLOCK";

export interface UnplacedBlock {
  blockId: string;
  label: string;
  classroomId: string;
  courseId: string;
  hours: number;
  reason: UnplacedReason;
}

export interface SchedulerRequest {
  dailyPeriodCount?: number;
  days?: DayOfWeek[];
  blocks: SchedulerBlock[];
  availability?: Record<string, AvailabilityStatus>;
  pinned?: PlacedSlot[];
  maxSearchNodes?: number;
}

export interface SchedulerResult {
  placed: PlacedSlot[];
  unplaced: UnplacedBlock[];
}

interface SlotState {
  placed: PlacedSlot[];
  classKeys: Set<string>;
  teacherKeys: Set<string>;
  roomKeys: Set<string>;
  groupDayKeys: Set<string>;
}

const slotKey = (id: string, day: DayOfWeek, period: number) => `${id}:${day}:${period}`;

export function teacherSlotKey(teacherId: string, day: DayOfWeek, period: number): string {
  return `${teacherId}:${day}:${period}`;
}

function createEmptyState(): SlotState {
  return {
    placed: [],
    classKeys: new Set(),
    teacherKeys: new Set(),
    roomKeys: new Set(),
    groupDayKeys: new Set()
  };
}

function occupy(state: SlotState, slot: PlacedSlot, groupKey?: string): void {
  state.placed.push(slot);
  state.classKeys.add(slotKey(slot.classroomId, slot.dayOfWeek, slot.period));
  slot.teacherIds.forEach((teacherId) =>
    state.teacherKeys.add(slotKey(teacherId, slot.dayOfWeek, slot.period))
  );
  if (slot.roomId) {
    state.roomKeys.add(slotKey(slot.roomId, slot.dayOfWeek, slot.period));
  }
  if (groupKey) {
    state.groupDayKeys.add(`${groupKey}:${slot.dayOfWeek}`);
  }
}

function release(state: SlotState, slot: PlacedSlot, groupKey?: string): void {
  const index = state.placed.indexOf(slot);
  if (index >= 0) {
    state.placed.splice(index, 1);
  }
  state.classKeys.delete(slotKey(slot.classroomId, slot.dayOfWeek, slot.period));
  slot.teacherIds.forEach((teacherId) =>
    state.teacherKeys.delete(slotKey(teacherId, slot.dayOfWeek, slot.period))
  );
  if (slot.roomId) {
    state.roomKeys.delete(slotKey(slot.roomId, slot.dayOfWeek, slot.period));
  }
  if (groupKey) {
    state.groupDayKeys.delete(`${groupKey}:${slot.dayOfWeek}`);
  }
}

function resetState(state: SlotState, pinned: PlacedSlot[]): void {
  state.placed = [];
  state.classKeys.clear();
  state.teacherKeys.clear();
  state.roomKeys.clear();
  state.groupDayKeys.clear();
  pinned.forEach((slot) => occupy(state, slot, slot.groupKey));
}

function materialsFor(block: SchedulerBlock, day: DayOfWeek, start: number): PlacedSlot[] {
  const hours = Math.max(1, Math.trunc(block.hours));
  return Array.from({ length: hours }, (_, offset) => ({
    blockId: block.id,
    classroomId: block.classroomId,
    courseId: block.courseId,
    teacherIds: [...block.teacherIds],
    roomId: block.roomId ?? null,
    dayOfWeek: day,
    period: start + offset
  }));
}

function rangeFree(
  block: SchedulerBlock,
  day: DayOfWeek,
  start: number,
  hours: number,
  state: SlotState,
  availability: Record<string, AvailabilityStatus>
): boolean {
  for (let offset = 0; offset < hours; offset += 1) {
    const period = start + offset;
    if (state.classKeys.has(slotKey(block.classroomId, day, period))) {
      return false;
    }
    for (const teacherId of block.teacherIds) {
      if (state.teacherKeys.has(slotKey(teacherId, day, period))) {
        return false;
      }
      if (
        availability[teacherSlotKey(teacherId, day, period)] === "UNAVAILABLE"
      ) {
        return false;
      }
    }
    if (block.roomId && state.roomKeys.has(slotKey(block.roomId, day, period))) {
      return false;
    }
  }
  return true;
}

function scoreCandidate(
  block: SchedulerBlock,
  day: DayOfWeek,
  start: number,
  hours: number,
  availability: Record<string, AvailabilityStatus>
): number {
  let score = start;
  if (block.preferredDays?.includes(day)) {
    score -= 100;
  }
  for (let offset = 0; offset < hours; offset += 1) {
    for (const teacherId of block.teacherIds) {
      if (
        availability[teacherSlotKey(teacherId, day, start + offset)] === "PREFER_NOT"
      ) {
        score += 25;
      }
    }
  }
  return score;
}

interface Candidate {
  day: DayOfWeek;
  start: number;
  score: number;
}

function candidatesFor(
  block: SchedulerBlock,
  state: SlotState,
  days: DayOfWeek[],
  availability: Record<string, AvailabilityStatus>,
  dailyPeriodCount: number
): Candidate[] {
  const candidates: Candidate[] = [];
  const hours = Math.max(1, Math.trunc(block.hours));

  for (const day of days) {
    if (block.groupKey && state.groupDayKeys.has(`${block.groupKey}:${day}`)) {
      continue;
    }
    for (let start = 1; start + hours - 1 <= dailyPeriodCount; start += 1) {
      if (!rangeFree(block, day, start, hours, state, availability)) {
        continue;
      }
      candidates.push({
        day,
        start,
        score: scoreCandidate(block, day, start, hours, availability)
      });
    }
  }

  return candidates.sort(
    (a, b) => a.score - b.score || days.indexOf(a.day) - days.indexOf(b.day) || a.start - b.start
  );
}

function diagnose(
  block: SchedulerBlock,
  state: SlotState,
  days: DayOfWeek[],
  availability: Record<string, AvailabilityStatus>,
  dailyPeriodCount: number
): UnplacedReason {
  if (!Number.isFinite(block.hours) || block.hours < 1 || block.hours > dailyPeriodCount) {
    return "INVALID_BLOCK";
  }

  if (block.teacherIds.length > 0) {
    const availableSlots = days.reduce((total, day) => {
      let count = 0;
      for (let period = 1; period <= dailyPeriodCount; period += 1) {
        const allAvailable = block.teacherIds.every(
          (teacherId) =>
            availability[teacherSlotKey(teacherId, day, period)] !== "UNAVAILABLE"
        );
        if (allAvailable) {
          count += 1;
        }
      }
      return total + count;
    }, 0);
    if (availableSlots === 0) {
      return "INSUFFICIENT_TEACHER_AVAILABILITY";
    }
  }

  const hasAnyCandidate =
    candidatesFor(block, state, days, availability, dailyPeriodCount).length > 0;
  if (!hasAnyCandidate && !Number.isFinite(block.hours)) {
    return "INVALID_BLOCK";
  }
  return "NO_CONTIGUOUS_FREE_SLOT";
}

export function autoSchedule(request: SchedulerRequest): SchedulerResult {
  const days = request.days ?? SCHEDULE_DAYS;
  const availability = request.availability ?? {};
  const dailyPeriodCount = request.dailyPeriodCount ?? DAILY_PERIOD_COUNT;
  const maxNodes = request.maxSearchNodes ?? 50_000;
  const pinned = request.pinned ?? [];
  const state = createEmptyState();
  pinned.forEach((slot) => occupy(state, slot, slot.groupKey));

  const blocks = [...request.blocks].sort(
    (a, b) =>
      b.hours - a.hours ||
      Number(b.teacherIds.length > 0) - Number(a.teacherIds.length > 0) ||
      a.id.localeCompare(b.id)
  );

  let nodes = 0;
  const tryPlace = (index: number): boolean => {
    nodes += 1;
    if (nodes > maxNodes) {
      return false;
    }
    if (index === blocks.length) {
      return true;
    }
    const block = blocks[index] as SchedulerBlock;
    for (const candidate of candidatesFor(
      block,
      state,
      days,
      availability,
      dailyPeriodCount
    )) {
      const slots = materialsFor(block, candidate.day, candidate.start);
      slots.forEach((slot) => occupy(state, slot, block.groupKey));
      if (tryPlace(index + 1)) {
        return true;
      }
      slots.forEach((slot) => release(state, slot, block.groupKey));
    }
    return false;
  };

  if (tryPlace(0)) {
    return { placed: state.placed.slice(pinned.length), unplaced: [] };
  }

  resetState(state, pinned);
  const placed: PlacedSlot[] = [];
  const unplaced: UnplacedBlock[] = [];

  for (const block of blocks) {
    const [candidate] = candidatesFor(block, state, days, availability, dailyPeriodCount);
    if (!candidate) {
      unplaced.push({
        blockId: block.id,
        label: block.label ?? block.id,
        classroomId: block.classroomId,
        courseId: block.courseId,
        hours: block.hours,
        reason: diagnose(block, state, days, availability, dailyPeriodCount)
      });
      continue;
    }
    const slots = materialsFor(block, candidate.day, candidate.start);
    slots.forEach((slot) => occupy(state, slot, block.groupKey));
    placed.push(...slots);
  }

  return { placed, unplaced };
}

function availabilityConflicts(
  candidate: PlacedSlot,
  hours: number,
  availability: Record<string, AvailabilityStatus>
): string[] {
  const conflicts: string[] = [];
  for (let offset = 0; offset < hours; offset += 1) {
    const period = candidate.period + offset;
    for (const teacherId of candidate.teacherIds) {
      if (availability[teacherSlotKey(teacherId, candidate.dayOfWeek, period)] === "UNAVAILABLE") {
        conflicts.push("TEACHER_UNAVAILABLE");
      }
    }
  }
  return conflicts;
}

function slotConflicts(candidate: PlacedSlot, slot: PlacedSlot, hours: number): string[] {
  const overlapsDay = slot.dayOfWeek === candidate.dayOfWeek;
  const overlapsPeriod = slot.period >= candidate.period && slot.period < candidate.period + hours;
  if (!overlapsDay || !overlapsPeriod) {
    return [];
  }
  const conflicts: string[] = [];
  if (slot.classroomId === candidate.classroomId) {
    conflicts.push("CLASS_CONFLICT");
  }
  if (slot.teacherIds.some((teacherId) => candidate.teacherIds.includes(teacherId))) {
    conflicts.push("TEACHER_CONFLICT");
  }
  if (candidate.roomId && slot.roomId && slot.roomId === candidate.roomId) {
    conflicts.push("ROOM_CONFLICT");
  }
  return conflicts;
}

export function validatePlacement(
  candidate: PlacedSlot,
  existing: PlacedSlot[],
  options: { hours?: number; availability?: Record<string, AvailabilityStatus> } = {}
): string[] {
  const hours = Math.max(1, Math.trunc(options.hours ?? 1));
  const conflicts = availabilityConflicts(candidate, hours, options.availability ?? {});
  for (const slot of existing) {
    conflicts.push(...slotConflicts(candidate, slot, hours));
  }
  return [...new Set(conflicts)];
}

export function splitHours(hours: number): number[] {
  if (hours <= 0) {
    return [];
  }
  if (hours <= 3) {
    return [hours];
  }
  const blocks: number[] = [];
  let remaining = hours;
  while (remaining > 0) {
    if (remaining === 4) {
      blocks.push(2, 2);
      break;
    }
    const chunk = Math.min(3, remaining);
    blocks.push(chunk);
    remaining -= chunk;
  }
  return blocks;
}
