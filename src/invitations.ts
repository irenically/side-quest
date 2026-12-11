const inviteParam = 'invite'
const tokenPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function inviteRoot() {
  return new URL(import.meta.env.BASE_URL, window.location.origin)
}

export function invitationLink(token: string) {
  const url = inviteRoot()
  url.searchParams.set(inviteParam, token)
  return url.href
}

export function parseInvitation(link: string) {
  try {
    const url = new URL(link)
    const root = inviteRoot()
    const token = url.searchParams.get(inviteParam)
    return url.origin === root.origin && url.pathname === root.pathname && token && tokenPattern.test(token)
      ? token
      : null
  } catch {
    return null
  }
}

export function clearInvitation() {
  const url = new URL(window.location.href)
  url.searchParams.delete(inviteParam)
  window.history.replaceState(window.history.state, '', url)
}
