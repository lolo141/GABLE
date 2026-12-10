export function authRedirect(next: string): string {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
}
