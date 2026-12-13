import { useEffect, useMemo, useState } from "react";
import { AuthProvider, useAuth } from "./auth";
import { LoginPage } from "./pages/Login";
import { ManagerClassDetail, ManagerClasses, ManagerSetup, ManagerUsers } from "./pages/Manager";
import { StudentAttendancePage, StudentReport } from "./pages/Student";
import { TeacherClass, TeacherClasses, TeacherCourse } from "./pages/Teacher";
import { Shell, roleLabel, type NavItem } from "./ui";
import "./styles.css";

type View =
  | { name: "classes" }
  | { name: "class"; classId: string }
  | { name: "setup" }
  | { name: "users" }
  | { name: "teacher-class"; classId: string }
  | { name: "teacher-course"; classId: string; courseId: string }
  | { name: "report" }
  | { name: "attendance" };

const NAV: Record<string, NavItem[]> = {
  MANAGER: [
    { key: "classes", label: "Classes & capacity" },
    { key: "setup", label: "Institution setup" },
    { key: "users", label: "Users" }
  ],
  TEACHER: [{ key: "classes", label: "My classes" }],
  STUDENT: [
    { key: "report", label: "Report card" },
    { key: "attendance", label: "Attendance" }
  ],
  PARENT: [{ key: "report", label: "Report card" }]
};

function AppContent() {
  const { user, logout } = useAuth();
  const [view, setView] = useState<View>({ name: "classes" });

  const nav = useMemo(() => (user ? (NAV[user.role] ?? []) : []), [user]);

  // A different account must not inherit the previous user's screen (or see a
  // manager-only view after logging in as a teacher/student).
  useEffect(() => {
    if (!user) return;
    const landing: View =
      user.role === "STUDENT" || user.role === "PARENT" ? { name: "report" } : { name: "classes" };
    setView(landing);
  }, [user?.id]);
  const activeKey = view.name === "class" || view.name === "teacher-class" || view.name === "teacher-course"
    ? "classes"
    : view.name;

  if (!user) return <LoginPage />;

  function navigate(key: string) {
    if (key === "classes") setView({ name: "classes" });
    else if (key === "setup") setView({ name: "setup" });
    else if (key === "users") setView({ name: "users" });
    else if (key === "report") setView({ name: "report" });
    else if (key === "attendance") setView({ name: "attendance" });
  }

  return (
    <Shell user={user} nav={nav} active={activeKey} onNavigate={navigate} onLogout={logout}>
      <div className="muted small">{roleLabel(user.role)} workspace</div>

      {view.name === "classes" && user.role === "MANAGER" && (
        <ManagerClasses onOpen={(classId) => setView({ name: "class", classId })} />
      )}
      {view.name === "class" && user.role === "MANAGER" && (
        <ManagerClassDetail classId={view.classId} onBack={() => setView({ name: "classes" })} />
      )}
      {view.name === "setup" && user.role === "MANAGER" && <ManagerSetup />}
      {view.name === "users" && user.role === "MANAGER" && <ManagerUsers />}

      {view.name === "classes" && user.role === "TEACHER" && (
        <TeacherClasses onOpenClass={(classId) => setView({ name: "teacher-class", classId })} />
      )}
      {view.name === "teacher-class" && user.role === "TEACHER" && (
        <TeacherClass
          classId={view.classId}
          onOpenCourse={(courseId) =>
            setView({ name: "teacher-course", classId: view.classId, courseId })
          }
          onBack={() => setView({ name: "classes" })}
        />
      )}
      {view.name === "teacher-course" && user.role === "TEACHER" && (
        <TeacherCourse
          classId={view.classId}
          courseId={view.courseId}
          onBack={() => setView({ name: "teacher-class", classId: view.classId })}
        />
      )}

      {view.name === "report" && (user.role === "STUDENT" || user.role === "PARENT") && <StudentReport />}
      {view.name === "attendance" && user.role === "STUDENT" && <StudentAttendancePage />}
    </Shell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
