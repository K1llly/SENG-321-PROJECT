import { useAuth } from '../lib/auth'
import { ManagerMockExams } from '../components/mock-exams/ManagerMockExams'
import { StudentMockExams } from '../components/mock-exams/StudentMockExams'
import { TeacherMockExams } from '../components/mock-exams/TeacherMockExams'

export default function MockExamsPage() {
  const { user } = useAuth()
  if (!user) return null
  if (user.role === 'MANAGER') return <ManagerMockExams />
  if (user.role === 'TEACHER') return <TeacherMockExams />
  return <StudentMockExams />
}
