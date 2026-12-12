import { BellRing, BookOpen, MapPinned, Target, UsersRound } from 'lucide-react'
import { useLocale } from './locale'
import { GuideSteps, type GuideStep } from './GuideSteps'
import { InstallGuide } from './PushSettings'

export function SetupGuide({ demo = false }: { demo?: boolean }) {
  const { t } = useLocale()
  const crew: GuideStep = {
    icon: UsersRound,
    color: 'pink',
    title: t('Join your crew'),
    text: t(
      'Choose Create account, then create a crew or open an invitation link from someone in your crew. Set your display name and avatar under My profile.',
    ),
  }
  const quest: GuideStep = {
    icon: Target,
    color: 'peach',
    title: t('Try your first quest'),
    text: t(
      demo
        ? 'Open a quest from World or Missions and complete it to see how XP works. Switch players in Settings to try sending a side quest.'
        : 'Open New Mission, choose an idea and assign it to yourself or a crew member. Open Missions to find incoming quests and mark completed ones.',
    ),
  }
  const map: GuideStep = {
    icon: MapPinned,
    color: 'cyan',
    title: t('Set up your map'),
    text: t(
      'Use Crew to set Home Base. Tap the crosshair on the map to allow your location. To share a point, open Crew locations and choose Share my current location.',
    ),
  }
  const notifications: GuideStep = {
    icon: BellRing,
    color: 'violet',
    title: t('Turn on the alerts you want'),
    text: t(
      'Go to My profile → Settings → Push notifications. Choose what to receive, set quiet hours or leave alerts off.',
    ),
  }
  return (
    <details className="install-guide setup-guide">
      <summary>
        <BookOpen size={17} aria-hidden="true" /> {t('Getting started with Side Quest')}
      </summary>
      <GuideSteps steps={demo ? [quest] : [crew, quest, map, notifications]} />
      <InstallGuide />
    </details>
  )
}
