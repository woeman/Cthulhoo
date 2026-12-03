import { describe, expect, it } from 'vitest';
import { hourLabel, reminderTimes } from '../src/native/reminder';

describe('the daily reminder', () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

  it('rings today when the hour is still ahead and the dive is not done', () => {
    const t = reminderTimes(at(29, 6), 8, false);
    expect(t).toHaveLength(7);
    expect(t[0]).toEqual(at(29, 8));
    expect(t[6]).toEqual(new Date(2026, 11, 5, 8));
  });

  it('leaves today out once the dive is done', () => {
    const t = reminderTimes(at(29, 6), 8, true);
    expect(t[0]).toEqual(at(30, 8));
    expect(t).toHaveLength(7);
  });

  it('leaves today out once the hour has passed', () => {
    expect(reminderTimes(at(29, 8), 8, false)[0]).toEqual(at(30, 8));
    expect(reminderTimes(at(29, 21, 30), 8, false)[0]).toEqual(at(30, 8));
  });

  it('stops after a week, so a diver who stays away is left in peace', () => {
    const t = reminderTimes(at(29, 6), 20, false);
    expect(t[t.length - 1].getTime() - t[0].getTime()).toBe(6 * 24 * 3600 * 1000);
  });

  it('names hours plainly', () => {
    expect([0, 8, 12, 13, 22].map(hourLabel)).toEqual(['12 midnight', '8 am', '12 noon', '1 pm', '10 pm']);
  });
});
