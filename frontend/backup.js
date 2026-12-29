// Version 1 envelope: 16-byte random salt, 12-byte nonce, AES-GCM ciphertext and tag.
// Bind to the original chain instance, contract, lot and bidder via additionalData.
const utf8 = new TextEncoder()
export async function backupKey(password) {
  if (typeof password !== 'string' || password.length < 10)
    throw Error('Mật khẩu sao lưu cần ít nhất 10 ký tự.')
  return crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey'])
}
async function params(password, salt, iv, tag) {
  const raw = typeof password === 'string' ? await backupKey(password) : password
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return [{ name: 'AES-GCM', iv, additionalData: utf8.encode(tag) }, key]
}
export async function seal(data, password) {
  const prefix = crypto.getRandomValues(new Uint8Array(28))
  const raw = await crypto.subtle.encrypt(
    ...(await params(password, prefix.slice(0, 16), prefix.slice(16), data.tag)),
    utf8.encode(JSON.stringify(data)),
  )
  return btoa(String.fromCharCode(...prefix, ...new Uint8Array(raw)))
}
export async function unseal(cipher, password, tag) {
  try {
    const raw = Uint8Array.from(atob(cipher), (s) => s.charCodeAt(0))
    const bytes = await crypto.subtle.decrypt(
      ...(await params(password, raw.slice(0, 16), raw.slice(16, 28), tag)),
      raw.slice(28),
    )
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw Error('Mật khẩu sao lưu không đúng hoặc bản sao không khớp.')
  }
}
