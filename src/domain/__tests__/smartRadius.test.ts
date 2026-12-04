import { recommendRadius, roundRadius } from '../alarm/smartRadius';
import { planningSpeedMps } from '../alarm/travelModes';

describe('smart radius', () => {
  it('scales with travel speed and warning time', () => {
    const train = recommendRadius({ mode: 'train', warningMinutes: 3 });
    const walk = recommendRadius({ mode: 'walk', warningMinutes: 3 });
    expect(train.radiusM).toBe(3700); // 20 m/s × 180 s + 50 m buffer → 3650 → rounded to 100 m
    expect(walk.radiusM).toBe(300); // 1.4 × 180 + 50 = 302 → 300
  });

  it('widens for poor accuracy and clamps to limits', () => {
    expect(recommendRadius({ mode: 'walk', warningMinutes: 1, accuracyM: 400 }).radiusM).toBe(500);
    expect(recommendRadius({ mode: 'walk', warningMinutes: 0 }).radiusM).toBe(100);
    expect(recommendRadius({ mode: 'train', warningMinutes: 60 }).radiusM).toBe(20000);
  });

  it('uses observed speed only when plausible for the mode', () => {
    expect(planningSpeedMps('bus', 15)).toBe(15);
    expect(planningSpeedMps('bus', 2)).toBe(7); // never below typical
    expect(planningSpeedMps('walk', 30)).toBe(3); // capped at mode max
    expect(planningSpeedMps('car', null)).toBe(11);
  });

  it('rounds to human steps', () => {
    expect(roundRadius(123)).toBe(100);
    expect(roundRadius(1234)).toBe(1200);
    expect(roundRadius(7340)).toBe(7500);
  });
});
