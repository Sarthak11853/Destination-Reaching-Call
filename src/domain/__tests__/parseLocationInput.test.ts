import { parseLocationInput } from '../geo/parseLocationInput';

const coords = (text: string) => {
  const r = parseLocationInput(text);
  return r.kind === 'coordinates' ? r.coordinate : null;
};

describe('parseLocationInput', () => {
  it('parses decimal pairs in common separators', () => {
    expect(coords('12.9716, 77.5946')).toEqual({ latitude: 12.9716, longitude: 77.5946 });
    expect(coords('-33.8688 151.2093')).toEqual({ latitude: -33.8688, longitude: 151.2093 });
    expect(coords('48.85;2.35')).toEqual({ latitude: 48.85, longitude: 2.35 });
  });

  it('rejects out-of-range coordinates', () => {
    expect(coords('95.1, 10')).toBeNull();
    expect(coords('10, 200')).toBeNull();
  });

  it('parses degrees-minutes-seconds', () => {
    const p = coords(`12°58'17.8"N 77°35'40.6"E`)!;
    expect(p.latitude).toBeCloseTo(12.97161, 4);
    expect(p.longitude).toBeCloseTo(77.59461, 4);
    expect(coords(`33°52'7.7"S 151°12'33.5"E`)!.latitude).toBeLessThan(0);
  });

  it('parses geo: URIs', () => {
    expect(coords('geo:37.786971,-122.399677')).toEqual({ latitude: 37.786971, longitude: -122.399677 });
    const r = parseLocationInput('geo:0,0?q=37.78,-122.39(Union Square)');
    expect(r).toEqual({ kind: 'coordinates', coordinate: { latitude: 37.78, longitude: -122.39 }, label: 'Union Square' });
  });

  it('prefers the exact pin (!3d!4d) over the viewport in Google Maps place URLs', () => {
    const url =
      'https://www.google.com/maps/place/Big+Ben/@51.5007,-0.1270,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d51.5007292!4d-0.1246254';
    const r = parseLocationInput(url);
    expect(r).toEqual({ kind: 'coordinates', coordinate: { latitude: 51.5007292, longitude: -0.1246254 }, label: 'Big Ben' });
  });

  it('parses Google Maps query and viewport URLs', () => {
    expect(coords('https://www.google.com/maps/search/?api=1&query=28.6139,77.2090')).toEqual({ latitude: 28.6139, longitude: 77.209 });
    expect(coords('https://maps.google.com/?q=40.7128,-74.0060')).toEqual({ latitude: 40.7128, longitude: -74.006 });
    expect(coords('https://www.google.co.in/maps/@19.0760,72.8777,14z')).toEqual({ latitude: 19.076, longitude: 72.8777 });
    expect(coords('https://www.google.com/maps/dir/?api=1&destination=35.6762,139.6503')).toEqual({ latitude: 35.6762, longitude: 139.6503 });
  });

  it('detects short links that need a redirect, even inside shared text', () => {
    expect(parseLocationInput('Big Ben https://maps.app.goo.gl/AbCdEf123')).toEqual({ kind: 'shortLink', url: 'https://maps.app.goo.gl/AbCdEf123' });
    expect(parseLocationInput('https://goo.gl/maps/xyz')).toEqual({ kind: 'shortLink', url: 'https://goo.gl/maps/xyz' });
  });

  it('returns none for plain text and non-maps URLs', () => {
    expect(parseLocationInput('Central Station')).toEqual({ kind: 'none' });
    expect(parseLocationInput('https://example.com/?q=1,2')).toEqual({ kind: 'none' });
    expect(parseLocationInput('   ')).toEqual({ kind: 'none' });
  });
});
