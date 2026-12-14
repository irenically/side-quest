import approvedWordmark from './assets/login-wordmark.webp'
import hudWordmark from './assets/hud-wordmark.webp'

export function Wordmark({ variant = 'stacked' }: { variant?: 'stacked' | 'hud' }) {
  const horizontal = variant === 'hud'
  return (
    <img
      className="sq-wordmark"
      src={horizontal ? hudWordmark : approvedWordmark}
      alt="Side Quest"
      width={horizontal ? 1417 : 800}
      height={horizontal ? 266 : 488}
    />
  )
}
