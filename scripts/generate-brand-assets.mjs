/**
 * Regenerates every raster brand asset from the two canonical SVG logos.
 *
 * Run `node scripts/generate-brand-assets.mjs` after replacing
 * `public/logo-green.svg` or `public/logo-white.svg`.
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

const PUBLIC_DIR = path.join(process.cwd(), 'public')
const GREEN_SVG = path.join(PUBLIC_DIR, 'logo-green.svg')
const WHITE_SVG = path.join(PUBLIC_DIR, 'logo-white.svg')

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 }

/** Renders the logo centered on a square canvas with a transparent background. */
const squareIcon = async (svg, size, background) => {
  const logo = await sharp(svg)
    .resize(Math.round(size * 0.82), Math.round(size * 0.82), { fit: 'inside' })
    .png()
    .toBuffer()

  return sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: logo, gravity: 'centre' }])
    .png()
    .toBuffer()
}

/** Wraps PNG-encoded icons in a standard multi-size ICO container. */
const buildIco = (frames) => {
  const header = Buffer.alloc(6 + frames.length * 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(frames.length, 4)

  let offset = header.length
  frames.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16
    header.writeUInt8(size === 256 ? 0 : size, entry)
    header.writeUInt8(size === 256 ? 0 : size, entry + 1)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })

  return Buffer.concat([header, ...frames.map(({ png }) => png)])
}

const green = await readFile(GREEN_SVG)
const white = await readFile(WHITE_SVG)

// Transparent rasters for structured data, social fallbacks and general use.
for (const [name, svg] of [
  ['logo-green.png', green],
  ['logo-white.png', white],
]) {
  await sharp(svg).resize(512, 512, { fit: 'inside' }).png().toBuffer().then((png) =>
    writeFile(path.join(PUBLIC_DIR, name), png),
  )
}

// Favicons and PWA icons use the transparent green logo directly, without a
// solid background square.
const iconSizes = [
  ['favicon-16x16.png', 16],
  ['favicon-32x32.png', 32],
  ['apple-touch-icon.png', 180],
  ['android-chrome-192x192.png', 192],
  ['android-chrome-512x512.png', 512],
]

const icoFrames = []
for (const [name, size] of iconSizes) {
  const png = await squareIcon(green, size, TRANSPARENT)
  await writeFile(path.join(PUBLIC_DIR, name), png)
  if (size <= 32) icoFrames.push({ png, size })
}

await writeFile(path.join(PUBLIC_DIR, 'favicon.ico'), buildIco(icoFrames))

console.log('Generated brand PNG and ICO assets from logo-green.svg / logo-white.svg')
