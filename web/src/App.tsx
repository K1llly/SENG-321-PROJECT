import { Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { Shell } from './components/Shell'
import { Loading } from './components/ui'
import { useAuth } from './lib/auth'
import { homeFor } from './lib/menu'
import AttendanceCouncilPage from './pages/AttendanceCouncilPage'
import AvailabilityPage from './pages/AvailabilityPage'
import ClassDetailPage from './pages/ClassDetailPage'
import ClassesPage from './pages/ClassesPage'
import DashboardPage from './pages/DashboardPage'
import GradesAnalysisPage from './pages/GradesAnalysisPage'
import LoginPage from './pages/LoginPage'
import MockExamsPage from './pages/MockExamsPage'
import OrganizationPage from './pages/OrganizationPage'
import ReportsPage from './pages/ReportsPage'
import StudentAttendancePage from './pages/StudentAttendancePage'
import StudentReportPage from './pages/StudentReportPage'
import TeacherClassesPage from './pages/TeacherClassesPage'
import TeacherCoursePage from './pages/TeacherCoursePage'
import TimetablePage from './pages/TimetablePage'
import UsersPage from './pages/UsersPage'
import WeightsPage from './pages/WeightsPage'

function ProtectedLayout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading />
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }

  return (
    <Shell
      user={user}
      onLogout={() => {
        logout()
        navigate('/login', { replace: true })
      }}
    >
      <Outlet />
    </Shell>
  )
}

function DashboardHome() {
  const { user } = useAuth()
  if (user?.role === 'MANAGER') {
    return <DashboardPage />
  }
  return <Navigate to={homeFor(user!.role)} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/dashboard" element={<DashboardHome />} />
        <Route path="/dashboard/classes" element={<ClassesPage />} />
        <Route path="/dashboard/classes/:classId" element={<ClassDetailPage />} />
        <Route path="/dashboard/users" element={<UsersPage />} />
        <Route path="/dashboard/organization" element={<OrganizationPage />} />
        <Route path="/dashboard/setup" element={<Navigate to="/dashboard/organization" replace />} />
        <Route path="/dashboard/timetable" element={<TimetablePage />} />
        <Route path="/dashboard/availability" element={<AvailabilityPage />} />
        <Route path="/dashboard/mock-exams" element={<MockExamsPage />} />
        <Route path="/dashboard/mock-results" element={<MockExamsPage />} />
        <Route path="/dashboard/grading" element={<GradesAnalysisPage />} />
        <Route path="/dashboard/grades" element={<GradesAnalysisPage />} />
        <Route path="/dashboard/weights" element={<WeightsPage />} />
        <Route path="/dashboard/council" element={<AttendanceCouncilPage />} />
        <Route path="/dashboard/reports" element={<ReportsPage />} />
        <Route path="/dashboard/my-classes" element={<TeacherClassesPage />} />
        <Route
          path="/dashboard/my-classes/:classId/courses/:courseId"
          element={<TeacherCoursePage />}
        />
        <Route path="/dashboard/report-card" element={<StudentReportPage />} />
        <Route path="/dashboard/attendance" element={<StudentAttendancePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
