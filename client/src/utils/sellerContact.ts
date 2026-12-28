interface SellerContactInput {
  telegram: string | null
  email: string | null
}

type SellerContact = { kind: 'telegram' | 'email'; href: string }

export function getSellerContact({ telegram, email }: SellerContactInput): SellerContact | null {
  const value = telegram?.trim() ?? ''
  // Accept a username or a public profile URL; always build our own t.me URL.
  const username = value.match(/^@?([a-z][a-z0-9_]{4,31})$/i)?.[1]
    ?? value.match(/^https?:\/\/(?:t\.me|telegram\.me)\/([a-z][a-z0-9_]{4,31})\/?$/i)?.[1]
  if (username) return { kind: 'telegram', href: `https://t.me/${username}` }

  const address = email?.trim() ?? ''
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return { kind: 'email', href: `mailto:${encodeURIComponent(address).replace('%40', '@')}` }
  }
  return null
}
