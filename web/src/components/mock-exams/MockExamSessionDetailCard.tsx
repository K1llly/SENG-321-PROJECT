import { Badge, Card, Empty, Table } from '../ui'
import { penaltyLabel } from '../../lib/mockExams'
import type { MockExamSessionDetail } from '../../types'

interface MockExamSessionDetailCardProps {
  detail: MockExamSessionDetail
}

function sectionCell(value: number | null, correct: number | null, wrong: number | null, blank: number | null): string {
  if (value === null) return '-'
  return `${correct ?? '-'} / ${wrong ?? '-'} / ${blank ?? '-'} = ${value.toFixed(2)}`
}

export function MockExamSessionDetailCard({ detail }: Readonly<MockExamSessionDetailCardProps>) {
  const head = [
    'Student',
    ...detail.sections.map((section) => `${section.subject} (${section.questionCount})`),
    'Total net'
  ]

  return (
    <Card
      title={detail.title}
      subtitle={`${detail.classroom.name} - ${detail.examDate} - ${detail.template.name} (${detail.template.totalQuestions} questions, ${penaltyLabel(detail.template.wrongPenaltyRatio)})`}
      actions={
        <div className="flex flex-wrap gap-1">
          {detail.affectsFinalGrade && <Badge tone="amber">Affects final grade</Badge>}
          {detail.participantCount !== null && (
            <Badge tone="slate">{detail.participantCount} with results</Badge>
          )}
        </div>
      }
    >
      {detail.students.length === 0 ? (
        <Empty>No students are enrolled in this class.</Empty>
      ) : (
        <Table head={head}>
          {detail.students.map((student) => (
            <tr key={student.studentId}>
              <td className="px-3 py-2">
                <p className="font-medium text-ink">{student.fullName}</p>
                <p className="text-xs text-muted">{student.username}</p>
              </td>
              {detail.sections.map((section) => {
                const result = student.sections.find((item) => item.sectionId === section.id)
                return (
                  <td key={section.id} className="whitespace-nowrap px-3 py-2">
                    {result
                      ? sectionCell(result.net, result.correct, result.wrong, result.blank)
                      : '-'}
                  </td>
                )
              })}
              <td className="whitespace-nowrap px-3 py-2 font-semibold text-ink">
                {student.hasResults ? student.totalNet.toFixed(2) : '-'}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {detail.averageNet !== null && (
        <p className="mt-3 text-sm text-muted">
          Class average net: <span className="font-semibold text-ink">{detail.averageNet.toFixed(2)}</span>
        </p>
      )}
    </Card>
  )
}
