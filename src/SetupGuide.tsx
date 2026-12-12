import { useLocale } from './locale'
import { InstallGuide } from './PushSettings'

export function SetupGuide({ demo = false }: { demo?: boolean }) {
  const { t } = useLocale()
  return (
    <details className="install-guide setup-guide">
      <summary>{t('Getting started with Side Quest')}</summary>
      <ol>
        {!demo && (
          <li>
            <strong>{t('Join your crew')}</strong>
            <p>
              {t(
                'Choose Create account, then create a crew or open an invitation link from someone in your crew. Set your display name and avatar under My profile.',
              )}
            </p>
          </li>
        )}
        <li>
          <strong>{t('Try your first quest')}</strong>
          <p>
            {t(
              demo
                ? 'Open a quest from World or Missions and complete it to see how XP works. Switch players in Settings to try sending a side quest.'
                : 'Open New Mission, choose an idea and assign it to yourself or a crew member. Open Missions to find incoming quests and mark completed ones.',
            )}
          </p>
        </li>
        {!demo && (
          <li>
            <strong>{t('Set up your map')}</strong>
            <p>
              {t(
                'Use Crew to set Home Base. Tap the crosshair on the map to allow your location. To share a point, open Crew locations and choose Share my current location.',
              )}
            </p>
          </li>
        )}
        {!demo && (
          <li>
            <strong>{t('Turn on the alerts you want')}</strong>
            <p>
              {t(
                'Go to My profile → Settings → Push notifications. Choose what to receive, set quiet hours or leave alerts off.',
              )}
            </p>
          </li>
        )}
      </ol>
      <InstallGuide />
    </details>
  )
}
