import { circlePolygon, destinationPoint, distanceM, interpolate } from '../geo/geo';
import { formatDistance } from '../geo/format';

describe('geo', () => {
  it('computes known distances (London → Paris ≈ 343.5 km)', () => {
    const d = distanceM({ latitude: 51.5074, longitude: -0.1278 }, { latitude: 48.8566, longitude: 2.3522 });
    expect(d / 1000).toBeCloseTo(343.5, 0);
  });

  it('destinationPoint round-trips with distanceM', () => {
    const origin = { latitude: 12.97, longitude: 77.59 };
    for (const bearing of [0, 45, 133, 270]) {
      expect(distanceM(origin, destinationPoint(origin, bearing, 2500))).toBeCloseTo(2500, 0);
    }
  });

  it('interpolates halfway', () => {
    const a = { latitude: 0, longitude: 0 };
    const b = { latitude: 0, longitude: 1 };
    expect(interpolate(a, b, 0.5).longitude).toBeCloseTo(0.5, 5);
  });

  it('builds a closed circle polygon at the requested radius', () => {
    const c = { latitude: 40, longitude: -74 };
    const ring = circlePolygon(c, 1000, 32).geometry.coordinates[0]!;
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    const [lng, lat] = ring[8]!;
    expect(distanceM(c, { latitude: lat!, longitude: lng! })).toBeCloseTo(1000, 0);
  });

  it('formats distances', () => {
    expect(formatDistance(347)).toBe('350 m');
    expect(formatDistance(4230)).toBe('4.2 km');
    expect(formatDistance(15400)).toBe('15 km');
    expect(formatDistance(100, 'imperial')).toBe('330 ft');
    expect(formatDistance(3218.7, 'imperial')).toBe('2.0 mi');
  });
});
