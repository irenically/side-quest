import type { LucideIcon } from 'lucide-react'

export type GuideStep = {
  icon: LucideIcon
  color?: 'pink' | 'peach' | 'cyan' | 'violet'
  title?: string
  text: string
}

export function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="guide-steps" role="list">
      {steps.map(({ icon: Icon, color = 'cyan', title, text }, index) => (
        <li key={text} className={'guide-step guide-step-' + color}>
          <span className="guide-step-visual" aria-hidden="true">
            <span>{index + 1}</span>
            <Icon size={24} strokeWidth={1.7} />
          </span>
          <div>
            {title && <strong>{title}</strong>}
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
