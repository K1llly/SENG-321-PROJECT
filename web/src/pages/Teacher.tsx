import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { api, errorMessage } from "../api";
import type {
  AttendanceStatus,
  ClassDetail,
  ClassRoom,
  Course,
  ExamConfig,
  ExamType
} from "../types";
import { Button, Card, ErrorBanner, Field, Notice, formatNumber } from "../ui";

const EXAM_TYPES: ExamType[] = [
  "MIDTERM",
  "FINAL",
  "MAKEUP",
  "PERFORMANCE",
  "WRITTEN_1",
  "WRITTEN_2",
  "LAB"
];

const ATTENDANCE_STATUSES: AttendanceStatus[] = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

export function TeacherClasses({ onOpenClass }: { onOpenClass: (classId: string) => void }) {
  const { token } = useAuth();
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<ClassRoom[]>("/classes", { token })
      .then(setClasses)
      .catch((err) => setError(errorMessage(err)));
  }, [token]);

  return (
    <>
      <ErrorBanner message={error} />
      <Card title="My classes">
        {classes.length === 0 ? (
          <Notice>You are not assigned to a class yet.</Notice>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th>Students</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {classes.map((item) => (
                <tr key={item.id} className="clickable" onClick={() => onOpenClass(item.id)}>
                  <td>
                    <strong>{item.name}</strong>
                  </td>
                  <td>{item.enrolled}</td>
                  <td><Button variant="ghost" onClick={() => onOpenClass(item.id)}>Open</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}

export function TeacherClass({
  classId,
  onOpenCourse,
  onBack
}: {
  classId: string;
  onOpenCourse: (courseId: string) => void;
  onBack: () => void;
}) {
  const { token } = useAuth();
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<ClassDetail>(`/classes/${classId}`, { token })
      .then(setDetail)
      .catch((err) => setError(errorMessage(err)));
  }, [classId, token]);

  if (!detail) {
    return (
      <>
        <ErrorBanner message={error} />
        <Card>
          <p className="muted">Loading class…</p>
        </Card>
      </>
    );
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ fontSize: 22 }}>{detail.name}</h1>
        <Button variant="ghost" onClick={onBack}>
          ← My classes
        </Button>
      </div>
      <ErrorBanner message={error} />

      <Card title="Courses">
        {detail.courses.length === 0 ? (
          <Notice>No courses in this class yet.</Notice>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Course</th>
                <th>Students</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {detail.courses.map((course: Course) => (
                <tr key={course.id} className="clickable" onClick={() => onOpenCourse(course.id)}>
                  <td>
                    <strong>{course.name}</strong>
                    {course.code && <span className="muted small"> {course.code}</span>}
                  </td>
                  <td>{detail.enrollments.length}</td>
                  <td><Button variant="ghost" onClick={() => onOpenCourse(course.id)}>Open</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}

export function TeacherCourse({
  classId,
  courseId,
  onBack
}: {
  classId: string;
  courseId: string;
  onBack: () => void;
}) {
  const { token } = useAuth();
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [weights, setWeights] = useState<ExamConfig[]>([
    { examType: "MIDTERM", weightPercentage: 40 },
    { examType: "FINAL", weightPercentage: 60 }
  ]);
  const [gradeStudent, setGradeStudent] = useState("");
  const [gradeType, setGradeType] = useState<ExamType>("MIDTERM");
  const [score, setScore] = useState("80");
  const [isMakeUp, setIsMakeUp] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [classDetail, config] = await Promise.all([
          api<ClassDetail>(`/classes/${classId}`, { token }),
          api<ExamConfig[]>(`/courses/${courseId}/exam-config`, { token })
        ]);
        setDetail(classDetail);
        if (config.length > 0) setWeights(config);
        const initial: Record<string, AttendanceStatus> = {};
        for (const enrollment of classDetail.enrollments) initial[enrollment.studentId] = "PRESENT";
        setAttendance(initial);
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, [classId, courseId, token]);

  const course = detail?.courses.find((c) => c.id === courseId);
  const totalWeight = weights.reduce((sum, w) => sum + Number(w.weightPercentage || 0), 0);

  function updateWeight(index: number, patch: Partial<ExamConfig>) {
    setWeights((current) => current.map((w, i) => (i === index ? { ...w, ...patch } : w)));
  }

  async function saveWeights(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await api(`/courses/${courseId}/exam-config`, {
        method: "PUT",
        token,
        body: { weights: weights.map((w) => ({ examType: w.examType, weightPercentage: Number(w.weightPercentage) })) }
      });
      setMessage(`Weights saved (total ${totalWeight}%).`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function addGrade(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await api(`/students/${gradeStudent}/grades`, {
        method: "POST",
        token,
        body: {
          courseId,
          examType: isMakeUp ? "FINAL" : gradeType,
          score: Number(score),
          isMakeUp: isMakeUp || undefined
        }
      });
      setMessage("Grade saved.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveAttendance(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await api(`/classes/${classId}/attendance`, {
        method: "POST",
        token,
        body: {
          date: attendanceDate,
          records: Object.entries(attendance).map(([studentId, status]) => ({ studentId, status }))
        }
      });
      setMessage("Attendance saved (re-submitting the same date updates it).");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return (
      <>
        <ErrorBanner message={error} />
        <Card>
          <p className="muted">Loading course…</p>
        </Card>
      </>
    );
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 22 }}>{course?.name ?? "Course"}</h1>
          <p className="muted small">{detail.name}</p>
        </div>
        <Button variant="ghost" onClick={onBack}>
          ← Courses
        </Button>
      </div>

      <ErrorBanner message={error} />
      {message && <Notice>{message}</Notice>}

      <Card title="Exam weights (US-03)">
        <form className="stack" onSubmit={saveWeights}>
          {weights.map((weight, index) => (
            <div className="row" key={`${weight.examType}-${index}`}>
              <Field label="Exam type">
                <select
                  value={weight.examType}
                  onChange={(e) => updateWeight(index, { examType: e.target.value as ExamType })}
                >
                  {EXAM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Weight (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weight.weightPercentage}
                  onChange={(e) => updateWeight(index, { weightPercentage: Number(e.target.value) })}
                />
              </Field>
            </div>
          ))}

          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className={totalWeight === 100 ? "badge ok" : "badge bad"}>Total {totalWeight}%</span>
            <div className="row" style={{ gap: 8 }}>
              <Button
                variant="ghost"
                onClick={() => setWeights((current) => [...current, { examType: "FINAL", weightPercentage: 0 }])}
              >
                + Add exam
              </Button>
              <Button type="submit" disabled={busy || totalWeight !== 100}>
                Save weights
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card title="Grade entry">
        <form className="row" onSubmit={addGrade}>
          <Field label="Student">
            <select value={gradeStudent} onChange={(e) => setGradeStudent(e.target.value)} required>
              <option value="">Select…</option>
              {detail.enrollments.map((enrollment) => (
                <option key={enrollment.id} value={enrollment.studentId}>
                  {enrollment.student?.fullName ?? enrollment.studentId.slice(0, 8)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Exam type">
            <select
              value={isMakeUp ? "MAKEUP" : gradeType}
              onChange={(e) => {
                const value = e.target.value as ExamType;
                setIsMakeUp(value === "MAKEUP");
                setGradeType(value === "MAKEUP" ? "FINAL" : value);
              }}
            >
              {EXAM_TYPES.filter((type) => type !== "MAKEUP").map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
              <option value="MAKEUP">MAKEUP (overrides FINAL)</option>
            </select>
          </Field>
          <Field label="Score (0–100)">
            <input
              type="number"
              min={0}
              max={100}
              value={score}
              onChange={(e) => setScore(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Save grade
          </Button>
        </form>
      </Card>

      <Card title="Attendance">
        <form className="stack" onSubmit={saveAttendance}>
          <Field label="Date">
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              required
            />
          </Field>

          {detail.enrollments.length === 0 ? (
            <Notice>No students enrolled.</Notice>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {detail.enrollments.map((enrollment) => (
                  <tr key={enrollment.id}>
                    <td>{enrollment.student?.fullName ?? enrollment.studentId.slice(0, 8)}</td>
                    <td>
                      <select
                        value={attendance[enrollment.studentId] ?? "PRESENT"}
                        onChange={(e) =>
                          setAttendance((current) => ({
                            ...current,
                            [enrollment.studentId]: e.target.value as AttendanceStatus
                          }))
                        }
                      >
                        {ATTENDANCE_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div>
            <Button type="submit" disabled={busy || detail.enrollments.length === 0}>
              Save attendance
            </Button>
          </div>
        </form>
      </Card>

      <p className="muted small">
        Current average is visible on the student's report card; weights must total{" "}
        <strong>{formatNumber(100)}%</strong>.
      </p>
    </>
  );
}
