import { describe, it, expect } from 'vitest'
import { decodeJwt, isTokenExpired } from './jwt'

function makeToken(payload: object): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${b64({ alg: 'none' })}.${b64(payload)}.`
}

describe('decodeJwt', () => {
  it('decodes sub/role/exp claims', () => {
    const token = makeToken({ sub: 'a@b.com', role: 'ADMIN', exp: 9999999999 })
    expect(decodeJwt(token)).toMatchObject({ sub: 'a@b.com', role: 'ADMIN' })
  })

  it('returns null for malformed tokens', () => {
    expect(decodeJwt('not-a-jwt')).toBeNull()
    expect(decodeJwt('a.b.c')).toBeNull()
    expect(decodeJwt('')).toBeNull()
  })
})

describe('isTokenExpired', () => {
  it('detects expired tokens', () => {
    const expired = makeToken({ sub: 'x', exp: Math.floor(Date.now() / 1000) - 10 })
    expect(isTokenExpired(expired)).toBe(true)
  })

  it('accepts valid tokens', () => {
    const valid = makeToken({ sub: 'x', exp: Math.floor(Date.now() / 1000) + 3600 })
    expect(isTokenExpired(valid)).toBe(false)
  })

  it('treats tokens without exp as expired', () => {
    expect(isTokenExpired(makeToken({ sub: 'x' }))).toBe(true)
  })
})
