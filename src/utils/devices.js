// The browser and system a User-Agent names, checked in order: each browser
// names the ones it is built on too (Edge says Chrome and Safari; Chrome says
// Safari), so the most particular comes first
const browsers = [
    ['Edge', /\bEdg(e|A|iOS)?\//],
    ['Opera', /\bOPR\//],
    ['Samsung Internet', /\bSamsungBrowser\//],
    ['Firefox', /\b(Firefox|FxiOS)\//],
    ['Chrome', /\b(Chrome|CriOS)\//],
    ['Safari', /\bVersion\/[\d.]+.*\bSafari\//],
];

// Android's User-Agent says Linux, and an iPad's may say Mac OS X
const systems = [
    ['Android', /\bAndroid\b/],
    ['iOS', /\b(iPhone|iPad|iPod)\b/],
    ['ChromeOS', /\bCrOS\b/],
    ['Windows', /\bWindows\b/],
    ['macOS', /\bMac OS X\b|\bMacintosh\b/],
    ['Linux', /\bLinux\b/],
];

const firstMatch = (candidates, userAgent) => candidates.find(([, pattern]) => pattern.test(userAgent))?.[0];

/**
 * A short name for the device a sign-in came from, from the User-Agent it
 * started with: "Firefox on Android". The service keeps none for a sign-in
 * from before it kept them.
 */
export function deviceLabel(userAgent) {
    if (typeof userAgent !== 'string' || userAgent.trim() === '') {
        return 'Unknown device';
    }
    const browser = firstMatch(browsers, userAgent);
    const system = firstMatch(systems, userAgent);

    if (browser && system) {
        return `${browser} on ${system}`;
    }
    return browser ?? system ?? 'Unknown device';
}
