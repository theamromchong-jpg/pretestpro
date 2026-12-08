export function isIOSDevice(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ reports Macintosh in UA with touch support
  return /macintosh/.test(ua) && maxTouchPoints > 1;
}

export function isStandaloneMode(
  matchesDisplayStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return matchesDisplayStandalone || navigatorStandalone === true;
}
