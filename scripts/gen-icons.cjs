// Dependency-free PNG icon generator for NexusDrive.
// Draws a rounded glass tile with a dual-chevron mark using a tiny SDF renderer.
const zlib = require('node:zlib')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuffer = Buffer.from(type, 'ascii')
  const body = Buffer.concat([typeBuffer, data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride)
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const mix = (a, b, t) => a + (b - a) * t

function roundedBoxDistance(x, y, half, radius) {
  const qx = Math.abs(x) - (half - radius)
  const qy = Math.abs(y) - (half - radius)
  const ax = Math.max(qx, 0)
  const ay = Math.max(qy, 0)
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - radius
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  let t = lengthSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSq
  t = clamp(t)
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function render(size) {
  const rgba = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5) / size - 0.5
      const y = (py + 0.5) / size - 0.5
      const distance = roundedBoxDistance(x, y, 0.46, 0.16)
      const edge = clamp(0.5 - distance * size, 0, 1)
      if (edge <= 0) continue

      const vertical = clamp(y + 0.5)
      let r = mix(17, 5, vertical)
      let g = mix(26, 8, vertical)
      let b = mix(46, 14, vertical)

      // Aurora glow in the upper right.
      const glow = clamp(1 - Math.hypot(x - 0.28, y + 0.28) * 1.8)
      r += 22 * glow
      g += 44 * glow
      b += 58 * glow

      // Glass border.
      if (distance > -0.022) {
        const borderMix = clamp((distance + 0.022) / 0.022)
        r = mix(r, 103, borderMix * 0.55)
        g = mix(g, 232, borderMix * 0.55)
        b = mix(b, 249, borderMix * 0.55)
      }

      // Dual chevron mark.
      const first = Math.min(
        segmentDistance(x, y, -0.26, -0.24, -0.02, 0),
        segmentDistance(x, y, -0.02, 0, -0.26, 0.24)
      )
      const second = Math.min(
        segmentDistance(x, y, 0.0, -0.24, 0.24, 0),
        segmentDistance(x, y, 0.24, 0, 0.0, 0.24)
      )
      const stroke = 0.052
      const mark = Math.min(first, second)
      if (mark < stroke + 0.05) {
        const glowStrength = clamp(1 - (mark - stroke) / 0.05) * 0.35
        r += 60 * glowStrength
        g += 120 * glowStrength
        b += 140 * glowStrength
      }
      if (first < stroke) {
        r = 103
        g = 232
        b = 249
      } else if (second < stroke) {
        r = 167
        g = 139
        b = 250
      }

      // Status LED.
      const led = Math.hypot(x + 0.27, y - 0.29)
      if (led < 0.032) {
        r = 74
        g = 222
        b = 128
      }

      const index = (py * size + px) * 4
      rgba[index] = clamp(Math.round(r), 0, 255)
      rgba[index + 1] = clamp(Math.round(g), 0, 255)
      rgba[index + 2] = clamp(Math.round(b), 0, 255)
      rgba[index + 3] = Math.round(edge * 255)
    }
  }
  return encodePng(size, size, rgba)
}

const outDir = join(__dirname, '..', 'build')
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'icon.png'), render(256))
writeFileSync(join(outDir, 'tray.png'), render(32))
console.log('Generated build/icon.png (256) and build/tray.png (32)')
