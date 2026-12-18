import { deviceLabel } from '@/utils/devices';

// Real User-Agents, as each browser sends them
const userAgents = {
    firefoxOnAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
    chromeOnWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    edgeOnWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    safariOnIPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    chromeOnIPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
    safariOnMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    chromeOnAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    samsungOnAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
    operaOnWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0',
    firefoxOnLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    chromeOnChromeOS: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('deviceLabel', () => {
    it.each([
        ['firefoxOnAndroid', 'Firefox on Android'],
        ['chromeOnWindows', 'Chrome on Windows'],
        ['edgeOnWindows', 'Edge on Windows'],
        ['safariOnIPhone', 'Safari on iOS'],
        ['chromeOnIPhone', 'Chrome on iOS'],
        ['safariOnMac', 'Safari on macOS'],
        ['chromeOnAndroid', 'Chrome on Android'],
        ['samsungOnAndroid', 'Samsung Internet on Android'],
        ['operaOnWindows', 'Opera on Windows'],
        ['firefoxOnLinux', 'Firefox on Linux'],
        ['chromeOnChromeOS', 'Chrome on ChromeOS'],
    ])('names %s', (name, label) => {
        expect(deviceLabel(userAgents[name])).toBe(label);
    });

    it('names the browser alone when the system is unknown', () => {
        expect(deviceLabel('Firefox/133.0')).toBe('Firefox');
    });

    it('names the system alone when the browser is unknown', () => {
        expect(deviceLabel('SomeApp/1.0 (Windows NT 10.0)')).toBe('Windows');
    });

    // A sign-in from before the service kept devices has none, and a client may send none
    it.each([null, undefined, '', '   ', 'curl/8.4.0'])('says the device is unknown for %j', userAgent => {
        expect(deviceLabel(userAgent)).toBe('Unknown device');
    });
});
