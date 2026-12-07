import { dedupePlaces, type LocalPlace, searchLocalPlaces } from '../places/localSearch';
import { offlineAreaFor, tileCount } from '../geo/tiles';

const place = (name: string, address = '', lat = 51.5, key = name): LocalPlace => ({
  key,
  source: 'saved',
  name,
  address,
  coordinate: { latitude: lat, longitude: -0.12 },
});

describe('local place search (works offline)', () => {
  const places = [place('Home'), place('King’s Cross St Pancras', 'Euston Road, London'), place('Café Zürich', 'Main Street'), place('Kingston', 'Surrey')];

  it('matches names, words and addresses, ignoring case and accents', () => {
    expect(searchLocalPlaces(places, 'cafe zur').map((p) => p.name)).toEqual(['Café Zürich']);
    expect(searchLocalPlaces(places, 'euston').map((p) => p.name)).toEqual(['King’s Cross St Pancras']);
    expect(searchLocalPlaces(places, 'pancras').map((p) => p.name)).toEqual(['King’s Cross St Pancras']);
  });

  it('ranks name prefixes first and needs every word', () => {
    expect(searchLocalPlaces(places, 'king').map((p) => p.name)).toEqual(['King’s Cross St Pancras', 'Kingston']);
    expect(searchLocalPlaces(places, 'king surrey').map((p) => p.name)).toEqual(['Kingston']);
    expect(searchLocalPlaces(places, 'airport')).toEqual([]);
  });

  it('returns everything (capped) for an empty query', () => {
    expect(searchLocalPlaces(places, '  ', 2)).toHaveLength(2);
  });

  it('drops duplicates of the same place, keeping the first', () => {
    const a = place('Home', '', 51.5, 'saved');
    const b = { ...place('home', '', 51.5003, 'recent'), source: 'recent' as const };
    const far = place('Home', '', 52, 'other-home');
    expect(dedupePlaces([a, b, far]).map((p) => p.key)).toEqual(['saved', 'other-home']);
  });
});

describe('offline map area', () => {
  it('counts tiles', () => {
    expect(tileCount([-180, -85, 180, 85], 0)).toBe(1);
    expect(tileCount([-180, -85, 180, 85], 2)).toBe(16);
  });

  it('downloads full detail for a small radius', () => {
    const area = offlineAreaFor({ latitude: 51.5, longitude: -0.12 }, 1_000);
    expect(area.maxZoom).toBe(14);
    expect(area.tiles).toBeLessThanOrEqual(250);
  });

  it('lowers the detail for a large radius to stay within the tile budget', () => {
    const area = offlineAreaFor({ latitude: 51.5, longitude: -0.12 }, 20_000);
    expect(area.maxZoom).toBeLessThan(14);
    expect(area.maxZoom).toBeGreaterThanOrEqual(10);
    expect(area.tiles).toBeLessThanOrEqual(250);
  });
});
