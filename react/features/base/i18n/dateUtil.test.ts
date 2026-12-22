import { describe, expect, it, vi } from 'vitest';

import { getLocalizedDurationFormatter } from './dateUtil';

vi.mock('./i18next', () => ({
    default: {
        language: 'en'
    }
}));

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

describe('getLocalizedDurationFormatter', () => {
    it('formats durations under one hour as MM:SS', () => {
        expect(getLocalizedDurationFormatter(0)).toBe('00:00');
        expect(getLocalizedDurationFormatter(999)).toBe('00:00');
        expect(getLocalizedDurationFormatter(59 * MS_PER_SECOND)).toBe('00:59');
        expect(getLocalizedDurationFormatter(60 * MS_PER_SECOND)).toBe('01:00');
        expect(getLocalizedDurationFormatter((59 * MS_PER_MINUTE) + (59 * MS_PER_SECOND))).toBe('59:59');
    });

    it('formats durations from one hour up to under one day as H:MM:SS', () => {
        expect(getLocalizedDurationFormatter(MS_PER_HOUR)).toBe('1:00:00');
        expect(getLocalizedDurationFormatter((10 * MS_PER_HOUR) + (5 * MS_PER_MINUTE) + (9 * MS_PER_SECOND)))
            .toBe('10:05:09');
        expect(getLocalizedDurationFormatter((23 * MS_PER_HOUR) + (59 * MS_PER_MINUTE) + (59 * MS_PER_SECOND)))
            .toBe('23:59:59');
    });

    it('formats durations of 24 hours and multi-day durations as Dd HH:MM:SS', () => {
        expect(getLocalizedDurationFormatter(24 * MS_PER_HOUR)).toBe('1d 00:00:00');
        expect(getLocalizedDurationFormatter(31 * MS_PER_DAY)).toBe('31d 00:00:00');
        expect(getLocalizedDurationFormatter(60 * MS_PER_DAY)).toBe('60d 00:00:00');
        expect(getLocalizedDurationFormatter(90 * MS_PER_DAY)).toBe('90d 00:00:00');
        expect(getLocalizedDurationFormatter(
            (31 * MS_PER_DAY) + MS_PER_HOUR + (2 * MS_PER_MINUTE) + (3 * MS_PER_SECOND)))
            .toBe('31d 01:02:03');
        expect(getLocalizedDurationFormatter(365 * MS_PER_DAY)).toBe('365d 00:00:00');
    });

    it('clamps negative and non-finite durations to 00:00', () => {
        expect(getLocalizedDurationFormatter(-5 * MS_PER_SECOND)).toBe('00:00');
        expect(getLocalizedDurationFormatter(Number.NaN)).toBe('00:00');
        expect(getLocalizedDurationFormatter(Number.POSITIVE_INFINITY)).toBe('00:00');
    });
});
