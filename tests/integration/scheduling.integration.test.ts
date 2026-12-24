import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import { assignTeacher, createClass, createCourse, enrollStudent } from "../../src/modules/classes/classes.service";
import {
  autoFillSchedule,
  createScheduleSlot,
  getSchedule,
  getTeacherAvailability,
  publishSchedule,
  setTeacherAvailability
} from "../../src/modules/scheduling/scheduling.service";
import { SCHEDULE_PERIODS } from "../../src/modules/scheduling/scheduling.grid";

const runIntegration = process.env.RUN_INTEGRATION === "1";

describe.runIf(runIntegration)("US-05 scheduling integration", () => {
  let managerId: string;
  let teacherId: string;
  let studentId: string;

  const manager = () => ({ id: managerId, username: "manager_it", role: "MANAGER" as const });
  const teacher = () => ({ id: teacherId, username: "teacher_it", role: "TEACHER" as const });
  const student = () => ({ id: studentId, username: "student_it", role: "STUDENT" as const });

  beforeAll(async () => {
    await prisma.scheduleSlot.deleteMany();
    await prisma.schedulePlan.deleteMany();
    await prisma.teacherAvailability.deleteMany();
    await prisma.grade.deleteMany();
    await prisma.reportCard.deleteMany();
    await prisma.attendance.deleteMany();
    await prisma.enrollment.deleteMany();
    await prisma.courseTeacher.deleteMany();
    await prisma.examConfig.deleteMany();
    await prisma.course.deleteMany();
    await prisma.classroom.deleteMany();
    await prisma.user.deleteMany();

    const managerUser = await prisma.user.create({
      data: { username: "manager_sched_it", passwordHash: "x", fullName: "Manager IT", role: "MANAGER" }
    });
    const teacherUser = await prisma.user.create({
      data: { username: "teacher_sched_it", passwordHash: "x", fullName: "Teacher IT", role: "TEACHER" }
    });
    const studentUser = await prisma.user.create({
      data: { username: "student_sched_it", passwordHash: "x", fullName: "Student IT", role: "STUDENT" }
    });
    managerId = managerUser.id;
    teacherId = teacherUser.id;
    studentId = studentUser.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.scheduleSlot.deleteMany();
    await prisma.schedulePlan.deleteMany();
    await prisma.teacherAvailability.deleteMany();
    await prisma.grade.deleteMany();
    await prisma.reportCard.deleteMany();
    await prisma.attendance.deleteMany();
    await prisma.enrollment.deleteMany();
    await prisma.courseTeacher.deleteMany();
    await prisma.examConfig.deleteMany();
    await prisma.course.deleteMany();
    await prisma.classroom.deleteMany();
  });

  it("saves availability, auto-fills, keeps a pinned slot and scopes the published schedule", async () => {
    const classroom = await createClass({ name: "9-SCHED-A", capacity: 10 });
    const course = await createCourse(classroom.id, { name: "Mathematics" });
    await assignTeacher(classroom.id, { courseId: course.id, teacherId });
    await enrollStudent(classroom.id, studentId);

    await setTeacherAvailability(teacher(), teacherId, {
      slots: [
        {
          dayOfWeek: "MONDAY",
          startTime: SCHEDULE_PERIODS[0]!.startTime,
          endTime: SCHEDULE_PERIODS[0]!.endTime,
          status: "UNAVAILABLE"
        }
      ]
    });
    const saved = await getTeacherAvailability(manager(), teacherId);
    expect(saved.slots).toHaveLength(1);

    const pinned = await createScheduleSlot(manager(), {
      courseId: course.id,
      dayOfWeek: "MONDAY",
      startTime: SCHEDULE_PERIODS[1]!.startTime,
      endTime: SCHEDULE_PERIODS[1]!.endTime,
      isPinned: true
    });
    expect(pinned.isPinned).toBe(true);

    const filled = await autoFillSchedule(manager(), {
      courses: [{ courseId: course.id, weeklyHours: 2, blocks: [2] }]
    });
    expect(filled.placedCount).toBe(2);
    expect(filled.unplaced).toHaveLength(0);

    const draftForTeacher = await getSchedule(teacher());
    expect(draftForTeacher.slots).toHaveLength(0);

    const published = await publishSchedule(manager());
    expect(published).toMatchObject({ status: "PUBLISHED", slotCount: 3 });

    const teacherSchedule = await getSchedule(teacher());
    expect(teacherSchedule.slots).toHaveLength(3);
    const studentSchedule = await getSchedule(student());
    expect(studentSchedule.slots).toHaveLength(3);
    expect(studentSchedule.slots.some((slot) => slot.isPinned)).toBe(true);
  });

  it("rejects a manual slot that conflicts with the class", async () => {
    const classroom = await createClass({ name: "9-SCHED-B", capacity: 10 });
    const course = await createCourse(classroom.id, { name: "Physics" });

    const input = {
      courseId: course.id,
      dayOfWeek: "TUESDAY" as const,
      startTime: SCHEDULE_PERIODS[0]!.startTime,
      endTime: SCHEDULE_PERIODS[0]!.endTime
    };
    await createScheduleSlot(manager(), input);
    await expect(createScheduleSlot(manager(), input)).rejects.toMatchObject({
      status: 409,
      code: "SCHEDULE_CONFLICT"
    });
  });
});
