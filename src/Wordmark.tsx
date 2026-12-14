import { Zap } from 'lucide-react'

export function Wordmark() {
  return (
    <span className="sq-wordmark">
      <span className="brand-mark" aria-hidden="true"><Zap size={21} fill="currentColor" /></span>
      <span>SIDE <i>QUEST</i></span>
    </span>
  )
}
