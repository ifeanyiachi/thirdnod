import { describe, expect, it } from 'vitest'
import { validateFile } from './storage'

const file = (bytes: number[], type: string) => new File([new Uint8Array(bytes)], 'me', { type })
const RIFF = [0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0]

describe('validateFile', () => {
  it('accepts a real WebP and refuses other RIFF files', async () => {
    const webp = file([...RIFF, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0], 'image/webp')
    await expect(validateFile(webp, ['image/webp'], 1)).resolves.toBe(webp)
    await expect(validateFile(file([...RIFF, 0x3c, 0x73, 0x76, 0x67], 'image/webp'), ['image/webp'], 1)).rejects.toThrow('does not match')
  })

  it('refuses an SVG that claims to be a PNG', async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'me.png', { type: 'image/png' })
    await expect(validateFile(svg, ['image/png'], 1)).rejects.toThrow('does not match')
  })
})
