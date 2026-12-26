export function penaltyLabel(ratio: number): string {
  if (ratio === 0) return 'No penalty'
  return `${ratio} wrong = 1 correct`
}

export function ratioText(ratio: number): string {
  if (ratio === 0) return '0'
  return String(ratio)
}

export interface ScorePreview {
  blank: number
  net: number
  valid: boolean
}

export function previewScore(
  questionCount: number,
  correct: number,
  wrong: number,
  ratio: number
): ScorePreview {
  const valid = Number.isFinite(correct) && Number.isFinite(wrong) && correct >= 0 && wrong >= 0 && correct + wrong <= questionCount
  if (!valid) {
    return { blank: 0, net: 0, valid: false }
  }
  const blank = questionCount - correct - wrong
  const raw = ratio > 0 ? correct - wrong / ratio : correct
  return { blank, net: Math.round(raw * 100) / 100, valid: true }
}

export function todayIso(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
