export const productImageLimit = 10 * 1024 * 1024
export const imageTooLarge = 'Ảnh sản phẩm vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn.'
export function validProductImage(value) {
  if (/^\/lots\/\d+\.jpg$/.test(value)) return true
  const prefix = /^data:image\/(jpeg|png|webp);base64,/.exec(value)
  if (!prefix) return false
  const body = value.slice(prefix[0].length)
  const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0
  return (
    body.length % 4 === 0 &&
    (body.length / 4) * 3 - padding <= productImageLimit &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(body)
  )
}
