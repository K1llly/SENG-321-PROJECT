import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { api, errorMessage } from "../api";
import type {
  ClassDetail,
  ClassRoom,
  InstitutionPreset,
  InstitutionType,
  PresetTemplate,
  User
} from "../types";
import { Badge, Button, Card, ErrorBanner, Field, Notice, formatNumber } from "../ui";

export function ManagerClasses({ onOpen }: { onOpen: (classId: string) => void }) {
  const { token } = useAuth();
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("20");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setClasses(await api<ClassRoom[]>("/classes", { token }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api<ClassRoom>("/classes", {
        method: "POST",
        token,
        body: { name: name.trim(), capacity: Number(capacity) }
      });
      setName("");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ErrorBanner message={error} />

      <Card title="Classes & capacity">
        <form className="row" onSubmit={create}>
          <Field label="Class / section name">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="9-A" required />
          </Field>
          <Field label="Capacity" hint="Must be greater than 0 (otherwise 400).">
            <input
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Create class
          </Button>
        </form>

        {classes.length === 0 ? (
          <Notice>No classes yet. Create the first one above.</Notice>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th>Enrolled</th>
                <th>Capacity</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {classes.map((item) => {
                const remaining = item.remainingCapacity ?? item.capacity - item.enrolled;
                return (
                  <tr key={item.id} className="clickable" onClick={() => onOpen(item.id)}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.enrolled}</td>
                    <td>{item.capacity}</td>
                    <td>{remaining <= 0 ? <Badge status="FULL" /> : `${remaining} seats left`}</td>
                    <td><Button variant="ghost" onClick={() => onOpen(item.id)}>Open</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}

export function ManagerClassDetail({ classId, onBack }: { classId: string; onBack: () => void }) {
  const { token } = useAuth();
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [assignCourse, setAssignCourse] = useState("");
  const [assignTeacher, setAssignTeacher] = useState("");
  const [enrollStudent, setEnrollStudent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [classDetail, people] = await Promise.all([
        api<ClassDetail>(`/classes/${classId}`, { token }),
        api<User[]>("/users", { token })
      ]);
      setDetail(classDetail);
      setUsers(people);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  useEffect(() => {
    void load();
  }, [classId]); // eslint-disable-line react-hooks/exhaustive-deps

  const teachers = useMemo(() => users.filter((u) => u.role === "TEACHER"), [users]);
  const students = useMemo(() => users.filter((u) => u.role === "STUDENT"), [users]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      await load();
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
          <p className="muted">Loading class…</p>
        </Card>
      </>
    );
  }

  const remaining = detail.remainingCapacity ?? detail.capacity - detail.enrolled;

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 22 }}>{detail.name}</h1>
          <p className="muted small">
            {detail.enrolled}/{detail.capacity} enrolled · {remaining} seats left
          </p>
        </div>
        <Button variant="ghost" onClick={onBack}>
          ← All classes
        </Button>
      </div>

      <ErrorBanner message={error} />

      <Card title="Courses">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/classes/${classId}/courses`, {
                method: "POST",
                token,
                body: { name: courseName.trim(), code: courseCode.trim() || undefined }
              });
              setCourseName("");
              setCourseCode("");
            });
          }}
        >
          <Field label="Course name">
            <input value={courseName} onChange={(e) => setCourseName(e.target.value)} required />
          </Field>
          <Field label="Code (optional)">
            <input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} />
          </Field>
          <Button type="submit" disabled={busy}>
            Add course
          </Button>
        </form>

        {detail.courses.length === 0 ? (
          <Notice>No courses yet.</Notice>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Course</th>
                <th>Teacher</th>
              </tr>
            </thead>
            <tbody>
              {detail.courses.map((course) => (
                <tr key={course.id}>
                  <td>
                    <strong>{course.name}</strong>{" "}
                    {course.code && <span className="muted small">{course.code}</span>}
                  </td>
                  <td>
                    {course.teachers.length === 0 ? (
                      <span className="muted">Not assigned</span>
                    ) : (
                      course.teachers
                        .map((t) => userById.get(t.teacherId)?.fullName ?? t.teacherId.slice(0, 8))
                        .join(", ")
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Teacher assignment">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/classes/${classId}/teachers`, {
                method: "POST",
                token,
                body: { courseId: assignCourse, teacherId: assignTeacher }
              });
              setAssignCourse("");
              setAssignTeacher("");
            });
          }}
        >
          <Field label="Course">
            <select value={assignCourse} onChange={(e) => setAssignCourse(e.target.value)} required>
              <option value="">Select…</option>
              {detail.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Teacher">
            <select value={assignTeacher} onChange={(e) => setAssignTeacher(e.target.value)} required>
              <option value="">Select…</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.fullName} ({teacher.username})
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" disabled={busy}>
            Assign
          </Button>
        </form>
      </Card>

      <Card title="Students">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/classes/${classId}/enrollments`, {
                method: "POST",
                token,
                body: { studentId: enrollStudent }
              });
              setEnrollStudent("");
            });
          }}
        >
          <Field label="Enroll a student" hint="A full class returns 409 (capacity is enforced atomically).">
            <select value={enrollStudent} onChange={(e) => setEnrollStudent(e.target.value)} required>
              <option value="">Select…</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.fullName} ({student.username})
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" disabled={busy}>
            Enroll
          </Button>
        </form>

        {detail.enrollments.length === 0 ? (
          <Notice>No students enrolled yet.</Notice>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Username</th>
              </tr>
            </thead>
            <tbody>
              {detail.enrollments.map((enrollment) => {
                const student = enrollment.student ?? userById.get(enrollment.studentId);
                return (
                  <tr key={enrollment.id}>
                    <td>{student?.fullName ?? enrollment.studentId.slice(0, 8)}</td>
                    <td className="muted">{student?.username ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}

const INSTITUTION_TYPES: InstitutionType[] = [
  "COURSES",
  "PRIMARY_SCHOOL",
  "MIDDLE_SCHOOL",
  "HIGH_SCHOOL",
  "UNIVERSITY"
];

export function ManagerSetup() {
  const { token } = useAuth();
  const [preset, setPreset] = useState<InstitutionPreset | null>(null);
  const [templates, setTemplates] = useState<PresetTemplate[]>([]);
  const [institutionType, setInstitutionType] = useState<InstitutionType>("HIGH_SCHOOL");
  const [academicTerm, setAcademicTerm] = useState("2026-2027 Fall");
  const [passingScore, setPassingScore] = useState("70");
  const [absenceThreshold, setAbsenceThreshold] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [current, list] = await Promise.all([
          api<InstitutionPreset>("/setup/preset", { token }).catch((err) => {
            if (err?.status === 404) return null;
            throw err;
          }),
          api<PresetTemplate[]>("/setup/presets", { token })
        ]);
        setTemplates(list);
        if (current) {
          setPreset(current);
          setInstitutionType(current.institutionType);
          setAcademicTerm(current.academicTerm);
          setPassingScore(String(current.passingScore));
          setAbsenceThreshold(current.absenceThreshold == null ? "" : String(current.absenceThreshold));
        }
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function applyTemplate(type: InstitutionType) {
    setInstitutionType(type);
    const template = templates.find((t) => t.institutionType === type);
    if (template) {
      setPassingScore(String(template.passingScore));
      setAbsenceThreshold(template.absenceThreshold == null ? "" : String(template.absenceThreshold));
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const saved = await api<InstitutionPreset>("/setup/preset", {
        method: "PUT",
        token,
        body: {
          institutionType,
          academicTerm: academicTerm.trim(),
          passingScore: Number(passingScore),
          absenceThreshold: absenceThreshold === "" ? null : Number(absenceThreshold)
        }
      });
      setPreset(saved);
      setMessage("Institution preset saved.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ErrorBanner message={error} />
      {message && <Notice>{message}</Notice>}

      <Card title="Institution setup (US-06)">
        {preset ? (
          <p className="muted small">
            Active preset: <strong>{preset.institutionType}</strong> · {preset.academicTerm} · passing{" "}
            {formatNumber(preset.passingScore)} · absence limit{" "}
            {preset.absenceThreshold == null ? "none" : preset.absenceThreshold}
          </p>
        ) : (
          <Notice>The wizard has not been run yet. Choose an institution type and save.</Notice>
        )}

        <form className="row" onSubmit={save}>
          <Field label="Institution type">
            <select
              value={institutionType}
              onChange={(e) => applyTemplate(e.target.value as InstitutionType)}
            >
              {INSTITUTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Academic term">
            <input value={academicTerm} onChange={(e) => setAcademicTerm(e.target.value)} required />
          </Field>
          <Field label="Passing score">
            <input
              type="number"
              min={0}
              max={100}
              value={passingScore}
              onChange={(e) => setPassingScore(e.target.value)}
              required
            />
          </Field>
          <Field label="Absence limit (days)">
            <input
              type="number"
              min={0}
              value={absenceThreshold}
              onChange={(e) => setAbsenceThreshold(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Save preset
          </Button>
        </form>
      </Card>

      <Card title="Built-in presets">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Grading</th>
              <th>Passing</th>
              <th>Absence</th>
              <th>Report</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((template) => (
              <tr key={template.institutionType}>
                <td>
                  <strong>{template.institutionType}</strong>
                </td>
                <td className="muted">{template.gradingSystem ?? "—"}</td>
                <td>{formatNumber(template.passingScore)}</td>
                <td>{template.absenceThreshold ?? "—"}</td>
                <td className="muted">{template.reportName ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

export function ManagerUsers() {
  const { token } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<User[]>("/users", { token })
      .then(setUsers)
      .catch((err) => setError(errorMessage(err)));
  }, [token]);

  return (
    <>
      <ErrorBanner message={error} />
      <Card title="Users">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.fullName}</td>
                <td className="muted">{user.username}</td>
                <td>{user.role}</td>
                <td>
                  <Badge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
