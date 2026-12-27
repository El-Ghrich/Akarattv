import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE } from '@/features/seo/components/ogImage/theme'
import { renderLogoOgImage } from '@/features/seo/components/ogImage/serve'

export const alt = OG_ALT
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const revalidate = 3600

export default async function Image() {
  return renderLogoOgImage()
}
