import { describe, expect, it } from 'vitest';

import { decideFit } from '../player-fit';

describe('decideFit', () => {
    const w = { names: 120, oneName: 90, tags: 60 };
    const SPEED = 48;

    it('keeps the corner and speed when both fit', () => {
        expect(decideFit(180, w, SPEED)).toEqual({ showTags: true, speedInMore: false, oneName: false, optionalInRow: true });
    });

    it('gives up the optional control first', () => {
        expect(decideFit(228, w, SPEED, true)).toEqual({ showTags: true, speedInMore: false, oneName: false, optionalInRow: true });
        expect(decideFit(227, w, SPEED, true)).toEqual({ showTags: true, speedInMore: false, oneName: false, optionalInRow: false });
    });

    it('drops the corner before speed', () => {
        expect(decideFit(179, w, SPEED)).toEqual({ showTags: false, speedInMore: false, oneName: false, optionalInRow: false });
        expect(decideFit(120, w, SPEED)).toEqual({ showTags: false, speedInMore: false, oneName: false, optionalInRow: false });
    });

    it('moves speed into More before dropping a name', () => {
        expect(decideFit(119, w, SPEED)).toEqual({ showTags: false, speedInMore: true, oneName: false, optionalInRow: false });
        expect(decideFit(72, w, SPEED)).toEqual({ showTags: false, speedInMore: true, oneName: false, optionalInRow: false });
    });

    it("keeps only the locale's name when both still do not fit", () => {
        expect(decideFit(71, w, SPEED)).toEqual({ showTags: false, speedInMore: true, oneName: true, optionalInRow: false });
    });

    it('shows everything until the identity has measured', () => {
        expect(decideFit(10, { names: 0, oneName: 0, tags: 0 }, SPEED)).toEqual({ showTags: true, speedInMore: false, oneName: false, optionalInRow: true });
    });
});
