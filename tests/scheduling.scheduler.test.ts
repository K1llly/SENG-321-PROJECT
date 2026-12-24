import { describe, expect, it } from "vitest";
import type { AvailabilityStatus, DayOfWeek } from "@prisma/client";
import {
  autoSchedule,
  splitHours,
  teacherSlotKey,
  validatePlacement,
  type PlacedSlot,
  type SchedulerBlock
} from "../src/modules/scheduling/scheduling.scheduler";

const block = (overrides: Partial<SchedulerBlock> = {}): SchedulerBlock => ({
  id: "b1",
  classroomId: "class-1",
  courseId: "course-1",
  teacherIds: ["t1"],
  roomId: "room-1",
  hours: 2,
  ...overrides
});

const Day = (day: string) => day as DayOfWeek;
const Status = (status: string) => status as AvailabilityStatus;

describe("US-05 hybrid auto-scheduler", () => {
  it("places blocks without conflicts", () => {
    const result = autoSchedule({
      dailyPeriodCount: 6,
      days: [Day("MONDAY"), Day("TUESDAY")],
      blocks: [
        block({ id: "math", hours: 2 }),
        block({ id: "physics", classroomId: "class-1", teacherIds: ["t2"], roomId: "room-1", hours: 1 })
      ]
    });

    expect(result.unplaced).toHaveLength(0);
    expect(result.placed).toHaveLength(3);
    expect(
      new Set(result.placed.map((slot) => `${slot.classroomId}:${slot.dayOfWeek}:${slot.period}`)).size
    ).toBe(3);
  });

  it("does not double-book a teacher across classes", () => {
    const result = autoSchedule({
      dailyPeriodCount: 1,
      days: [Day("MONDAY")],
      blocks: [
        block({ id: "a", classroomId: "class-a", teacherIds: ["t1"], roomId: null, hours: 1 }),
        block({ id: "b", classroomId: "class-b", teacherIds: ["t1"], roomId: null, hours: 1 })
      ]
    });

    expect(result.placed).toHaveLength(1);
    expect(result.unplaced).toHaveLength(1);
    expect(result.unplaced[0]?.reason).toBe("NO_CONTIGUOUS_FREE_SLOT");
  });

  it("does not place a block on an unavailable teacher slot", () => {
    const availability = {
      [teacherSlotKey("t1", Day("MONDAY"), 1)]: Status("UNAVAILABLE"),
      [teacherSlotKey("t1", Day("MONDAY"), 2)]: Status("UNAVAILABLE")
    };

    const result = autoSchedule({
      dailyPeriodCount: 2,
      days: [Day("MONDAY")],
      availability,
      blocks: [block({ teacherIds: ["t1"], hours: 1, roomId: null })]
    });

    expect(result.placed).toHaveLength(0);
    expect(result.unplaced[0]?.reason).toBe("INSUFFICIENT_TEACHER_AVAILABILITY");
  });

  it("keeps pinned slots and fills the next free slot", () => {
    const pinned: PlacedSlot[] = [
      {
        blockId: "pinned",
        classroomId: "class-1",
        courseId: "course-1",
        teacherIds: ["t1"],
        roomId: "room-1",
        dayOfWeek: Day("MONDAY"),
        period: 1
      }
    ];

    const result = autoSchedule({
      dailyPeriodCount: 2,
      days: [Day("MONDAY")],
      pinned,
      blocks: [
        block({
          id: "new",
          classroomId: "class-2",
          courseId: "course-2",
          teacherIds: ["t1"],
          roomId: "room-2",
          hours: 1
        })
      ]
    });

    expect(result.placed).toEqual([
      expect.objectContaining({ blockId: "new", dayOfWeek: "MONDAY", period: 2 })
    ]);
  });

  it("keeps a new block on another day when the same course has a pinned slot", () => {
    const pinned: PlacedSlot[] = [
      {
        blockId: "pinned",
        classroomId: "class-1",
        courseId: "course-1",
        teacherIds: ["t1"],
        roomId: "room-1",
        dayOfWeek: Day("MONDAY"),
        period: 1,
        groupKey: "course-1"
      }
    ];

    const result = autoSchedule({
      dailyPeriodCount: 2,
      days: [Day("MONDAY"), Day("TUESDAY")],
      pinned,
      blocks: [
        block({
          id: "new",
          classroomId: "class-1",
          courseId: "course-1",
          teacherIds: ["t1"],
          roomId: "room-1",
          hours: 1,
          groupKey: "course-1"
        })
      ]
    });

    expect(result.placed).toEqual([
      expect.objectContaining({ blockId: "new", dayOfWeek: "TUESDAY", period: 1 })
    ]);
  });

  it("distributes blocks of the same course across different days", () => {
    const result = autoSchedule({
      dailyPeriodCount: 7,
      days: [Day("MONDAY"), Day("TUESDAY")],
      blocks: [
        block({ id: "b1", groupKey: "math-10a", hours: 3, roomId: null }),
        block({ id: "b2", groupKey: "math-10a", hours: 3, roomId: null })
      ]
    });

    expect(result.unplaced).toHaveLength(0);
    expect(new Set(result.placed.map((slot) => slot.dayOfWeek)).size).toBe(2);
  });

  it("reports an invalid block instead of throwing", () => {
    const result = autoSchedule({
      dailyPeriodCount: 4,
      days: [Day("MONDAY")],
      blocks: [block({ hours: 8 })]
    });

    expect(result.placed).toHaveLength(0);
    expect(result.unplaced[0]?.reason).toBe("INVALID_BLOCK");
  });

  it("uses PREFER_NOT as a soft constraint", () => {
    const availability = {
      [teacherSlotKey("t1", Day("MONDAY"), 1)]: Status("PREFER_NOT")
    };
    const result = autoSchedule({
      dailyPeriodCount: 2,
      days: [Day("MONDAY")],
      availability,
      blocks: [block({ hours: 1, roomId: null })]
    });

    expect(result.placed[0]?.period).toBe(2);
  });

  it("validates manual placement conflicts", () => {
    const existing: PlacedSlot[] = [
      {
        blockId: "x",
        classroomId: "class-1",
        courseId: "course-1",
        teacherIds: ["t1"],
        roomId: "room-1",
        dayOfWeek: Day("MONDAY"),
        period: 1
      }
    ];

    expect(
      validatePlacement(
        {
          blockId: "y",
          classroomId: "class-1",
          courseId: "course-2",
          teacherIds: ["t2"],
          roomId: "room-2",
          dayOfWeek: Day("MONDAY"),
          period: 1
        },
        existing
      )
    ).toContain("CLASS_CONFLICT");

    expect(
      validatePlacement(
        {
          blockId: "y",
          classroomId: "class-2",
          courseId: "course-2",
          teacherIds: ["t1"],
          roomId: "room-2",
          dayOfWeek: Day("MONDAY"),
          period: 1
        },
        existing
      )
    ).toContain("TEACHER_CONFLICT");

    expect(
      validatePlacement(
        {
          blockId: "y",
          classroomId: "class-2",
          courseId: "course-2",
          teacherIds: ["t3"],
          roomId: "room-1",
          dayOfWeek: Day("MONDAY"),
          period: 1
        },
        existing
      )
    ).toContain("ROOM_CONFLICT");

    expect(
      validatePlacement(
        {
          blockId: "y",
          classroomId: "class-2",
          courseId: "course-2",
          teacherIds: ["t1"],
          roomId: "room-2",
          dayOfWeek: Day("MONDAY"),
          period: 3
        },
        existing,
        { availability: { [teacherSlotKey("t1", Day("MONDAY"), 3)]: Status("UNAVAILABLE") } }
      )
    ).toContain("TEACHER_UNAVAILABLE");
  });
});

describe("splitHours", () => {
  it("splits weekly hours into contiguous blocks", () => {
    expect(splitHours(6)).toEqual([3, 3]);
    expect(splitHours(5)).toEqual([3, 2]);
    expect(splitHours(4)).toEqual([2, 2]);
    expect(splitHours(3)).toEqual([3]);
    expect(splitHours(1)).toEqual([1]);
    expect(splitHours(0)).toEqual([]);
  });

  it("preserves the total for every hour count", () => {
    for (let hours = 1; hours <= 20; hours += 1) {
      expect(splitHours(hours).reduce((total, value) => total + value, 0)).toBe(hours);
    }
  });
});
