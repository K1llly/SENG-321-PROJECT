import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { api, errorMessage } from "../api";
import type { ReportCard, StudentAttendance } from "../types";
import { Badge, Card, ErrorBanner, Notice, formatNumber } from "../ui";

export function StudentReport() {
  const { token, user } = useAuth();
  const [card, setCard] = useState<ReportCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void api<ReportCard>(`/students/${user.id}/report-card?final=true`, { token })
      .then(setCard)
      .catch((err) => setError(errorMessage(err)));
  }, [token, user]);

  return (
    <>
      <ErrorBanner message={error} />
      {card && (
        <>
          <Card title="Report card">
            <div className="grid-2">
              <div className="stat">
                <div className="stat-value">{formatNumber(card.finalAverage)}</div>
                <div className="stat-label">Weighted average</div>
              </div>
              <div className="stat">
                <div className="stat-value">
                  <Badge status={card.status} />
                </div>
                <div className="stat-label">Overall status</div>
              </div>
            </div>
            {card.status === "PROVISIONAL" && (
              <Notice>
                Provisional: at least one course still has an unfinished exam configuration.
              </Notice>
            )}
            <p className="muted small">Generated at {new Date(card.generatedAt).toLocaleString()}</p>
          </Card>

          <Card title="Courses">
            {card.courses.length === 0 ? (
              <Notice>No courses yet.</Notice>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Average</th>
                    <th>Weight configured</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {card.courses.map((course) => (
                    <tr key={course.courseId}>
                      <td>
                        <strong>{course.courseName}</strong>
                      </td>
                      <td>{formatNumber(course.weightedAverage)}</td>
                      <td className="muted">{formatNumber(course.totalWeight)}%</td>
                      <td>
                        <Badge status={course.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </>
  );
}

export function StudentAttendancePage() {
  const { token, user } = useAuth();
  const [attendance, setAttendance] = useState<StudentAttendance | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void api<StudentAttendance>(`/students/${user.id}/attendance`, { token })
      .then(setAttendance)
      .catch((err) => setError(errorMessage(err)));
  }, [token, user]);

  return (
    <>
      <ErrorBanner message={error} />
      {attendance && (
        <>
          <Card title="Attendance">
            <div className="grid-2">
              <div className="stat">
                <div className="stat-value">{attendance.totalPresent}</div>
                <div className="stat-label">Present</div>
              </div>
              <div className="stat">
                <div className="stat-value">{attendance.totalAbsent}</div>
                <div className="stat-label">Unexcused absences</div>
              </div>
              <div className="stat">
                <div className="stat-value">{attendance.totalExcused}</div>
                <div className="stat-label">Excused absences</div>
              </div>
              <div className="stat">
                <div className="stat-value">{attendance.totalLate}</div>
                <div className="stat-label">Late</div>
              </div>
            </div>

            <p className="muted small">
              Absence limit: {attendance.absenceThreshold == null ? "not configured" : `${attendance.absenceThreshold} days`}
              {attendance.overAbsenceLimit && (
                <>
                  {" · "}
                  <strong style={{ color: "var(--bad)" }}>Over the absence limit</strong>
                </>
              )}
            </p>
          </Card>

          <Card title="Records">
            {attendance.records.length === 0 ? (
              <Notice>No attendance recorded yet.</Notice>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.records.map((record) => (
                    <tr key={record.id}>
                      <td>{record.date}</td>
                      <td>
                        <Badge status={record.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </>
  );
}
