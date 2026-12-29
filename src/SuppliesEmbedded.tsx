import { EmbeddedAppSurface } from './EmbeddedAppSurface'
import { EmbeddedSuppliesApp } from '../poka-svezhee/src/EmbeddedApp'
import suppliesCss from '../poka-svezhee/src/style.css?raw'

const scopedCss = suppliesCss
  .replaceAll(':root', ':host')
  .replace(/(^|[},])\s*body(?=\s*\{)/gm, '$1:host')
  + '\n:host { display: block; min-height: 100%; }'

export default function SuppliesEmbedded({ onBack, access }: { onBack: () => void; access?: { userId: string; crew: { id: string; name: string } } }) {
  return <EmbeddedAppSurface name="supplies" css={scopedCss}>
    {container => <EmbeddedSuppliesApp portalContainer={container} onBack={onBack} access={access} />}
  </EmbeddedAppSurface>
}
