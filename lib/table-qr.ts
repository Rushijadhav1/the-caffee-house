export function tableQrUrl(origin: string, cafeSlug: string, token: string) {
  return `${origin}/cafe/${encodeURIComponent(cafeSlug)}/menu?table=${encodeURIComponent(token)}`
}
