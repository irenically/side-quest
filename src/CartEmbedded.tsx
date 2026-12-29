import { EmbeddedAppSurface } from './EmbeddedAppSurface'
import { EmbeddedCartApp } from '../fellowship-of-the-cart/src/EmbeddedApp'
import cartCss from '../fellowship-of-the-cart/src/styles/global.css?raw'

const assetBase = import.meta.env.BASE_URL + 'fellowship-of-the-cart/assets/'
const scopedCss = cartCss
  .replaceAll(':root', ':host')
  .replaceAll('body::before', ':host::before')
  .replace(/(^|[},])\s*html(?=\s*\{)/gm, '$1:host')
  .replace(/(^|[},])\s*body(?=\s*\{)/gm, '$1:host')
  .replaceAll('#root', '.embedded-root')
  .replaceAll('url("/assets/', `url("${assetBase}`)
  + '\n:host { display: block; min-height: 100%; }'

export default function CartEmbedded({ onBack }: { onBack: () => void }) {
  return <EmbeddedAppSurface name="cart" css={scopedCss}>
    {container => <EmbeddedCartApp portalContainer={container} sideQuestUrl={new URL(import.meta.env.BASE_URL, window.location.origin).href} onBack={onBack} />}
  </EmbeddedAppSurface>
}
