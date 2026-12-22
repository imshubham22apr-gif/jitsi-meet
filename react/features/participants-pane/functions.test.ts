// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

import { IReduxState } from '../app/types';
import { IParticipant } from '../base/participants/types';

import { getSortedParticipantIds, participantMatchesSearch } from './functions';

vi.hoisted(() => {
    vi.stubGlobal('config', {});
    vi.stubGlobal('interfaceConfig', {});
});

vi.mock('../../../modules/UI/videolayout/LargeVideoManager', () => ({}));
vi.mock('../../../modules/UI/videolayout/VideoContainer', () => ({}));
vi.mock('../base/environment/environment', () => ({}));
vi.mock('../base/i18n/i18next', () => {
    return { default: { t: (key: string) => key } };
});
vi.mock('../base/i18n/languageDetector.web', () => {
    return { default: {} };
});
vi.mock('../base/lib-jitsi-meet/_', () => {
    return {
        default: {
            analytics: {},
            constants: {},
            errors: {
                conference: {},
                connection: {},
                track: {}
            },
            events: { track: {} },
            util: { browser: {} }
        }
    };
});
vi.mock('../base/lib-jitsi-meet/_.web', () => {
    return {
        default: {
            analytics: {},
            constants: {},
            errors: {
                conference: {},
                connection: {},
                track: {}
            },
            events: { track: {} },
            util: { browser: {} }
        }
    };
});
vi.mock('../base/lib-jitsi-meet', () => {
    return {
        default: {
            errors: {
                conference: {},
                connection: {}
            },
            util: { browser: {} }
        },
        JitsiConferenceErrors: {},
        JitsiConferenceEvents: {},
        JitsiConnectionErrors: {},
        JitsiE2ePingEvents: {},
        JitsiParticipantConnectionStatus: {},
        JitsiRecordingConstants: {
            mode: {},
            status: {
                OFF: 'off',
                ON: 'on',
                PENDING: 'pending'
            }
        },
        JitsiTrackErrors: {},
        JitsiTrackEvents: {},
        JitsiTrackStreamingStatus: {},
        browser: {}
    };
});

describe('participantMatchesSearch', () => {
    const jose = { name: 'José Álvarez' };

    it('matches every participant when the search is empty', () => {
        expect(participantMatchesSearch(jose, '')).toBe(true);
        expect(participantMatchesSearch(undefined, '')).toBe(true);
    });

    it.each([
        [ 'jose' ],
        [ 'José' ],
        [ 'JOSÉ' ],
        [ 'álv' ],
        [ 'é' ],
        [ 'josé álvarez' ]
    ])('matches "José Álvarez" when searching for "%s"', query => {
        expect(participantMatchesSearch(jose, query)).toBe(true);
    });

    it('matches an unaccented name when the search has accents', () => {
        expect(participantMatchesSearch({ name: 'Jose Alvarez' }, 'José')).toBe(true);
    });

    it('ignores spaces around the search', () => {
        expect(participantMatchesSearch(jose, '  jose  ')).toBe(true);
    });

    it('uses the display name when there is no name', () => {
        expect(participantMatchesSearch({ displayName: 'Zoë' }, 'zoe')).toBe(true);
    });

    it('does not match other names', () => {
        expect(participantMatchesSearch(jose, 'maria')).toBe(false);
        expect(participantMatchesSearch(undefined, 'josé')).toBe(false);
    });
});

interface IMockParticipantsStateOptions {
    dominantSpeaker?: string;
    local?: IParticipant;
    raisedHandsQueue?: Array<{ id: string; raisedHandTimestamp: number; }>;
    remote?: Map<string, IParticipant>;
    remoteParticipants?: Array<string>;
}

/**
 * Builds a minimal Redux state slice sufficient for {@link getSortedParticipantIds}.
 *
 * @param {IMockParticipantsStateOptions} options - Overrides for participant and filmstrip state.
 * @returns {IReduxState}
 */
function createParticipantsState(options: IMockParticipantsStateOptions = {}): IReduxState {
    const remoteParticipants = options.remoteParticipants ?? [];
    const remote = options.remote ?? new Map(
        remoteParticipants
            .filter(Boolean)
            .map(id => [ id, { id, local: false } ])
    );

    return {
        'features/base/participants': {
            dominantSpeaker: options.dominantSpeaker,
            local: options.local,
            localScreenShare: undefined,
            raisedHandsQueue: options.raisedHandsQueue ?? [],
            remote
        },
        'features/filmstrip': {
            remoteParticipants
        }
    } as unknown as IReduxState;
}

describe('getSortedParticipantIds', () => {
    it('returns an empty array when there is no local participant and no remote participants', () => {
        const state = createParticipantsState();

        expect(getSortedParticipantIds(state)).toEqual([]);
    });

    it('omits the missing local participant when only remote participants exist', () => {
        const state = createParticipantsState({
            remoteParticipants: [ 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'remote-1', 'remote-2' ]);
    });

    it('omits invalid participant IDs such as empty local IDs', () => {
        const state = createParticipantsState({
            local: { id: '', local: true },
            raisedHandsQueue: [
                { id: '', raisedHandTimestamp: 50 },
                { id: 'remote-2', raisedHandTimestamp: 100 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'remote-2', 'remote-1' ]);
    });

    it('places the local participant before remote participants in normal ordering', () => {
        const state = createParticipantsState({
            local: { id: 'local-1', local: true },
            remoteParticipants: [ 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'local-1', 'remote-1', 'remote-2' ]);
        expect(getSortedParticipantIds(() => state)).toEqual([ 'local-1', 'remote-1', 'remote-2' ]);
    });

    it('deduplicates overlapping IDs while preserving order', () => {
        const state = createParticipantsState({
            local: { id: 'local-1', local: true },
            remoteParticipants: [ 'remote-1', 'local-1', 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'local-1', 'remote-1', 'remote-2' ]);
    });

    it('orders raised-hand participants after local in queue order without duplicates', () => {
        const state = createParticipantsState({
            local: { id: 'local-1', local: true },
            raisedHandsQueue: [
                { id: 'remote-3', raisedHandTimestamp: 100 },
                { id: 'remote-1', raisedHandTimestamp: 200 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2', 'remote-3' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'local-1', 'remote-3', 'remote-1', 'remote-2' ]);
    });

    it('keeps local participant in raised-hand queue order when local hand is raised', () => {
        const state = createParticipantsState({
            local: { id: 'local-1', local: true },
            raisedHandsQueue: [
                { id: 'remote-2', raisedHandTimestamp: 100 },
                { id: 'local-1', raisedHandTimestamp: 200 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'remote-2', 'local-1', 'remote-1' ]);
    });

    it('places dominant speaker first when they do not have a raised hand', () => {
        const state = createParticipantsState({
            dominantSpeaker: 'remote-2',
            local: { id: 'local-1', local: true },
            raisedHandsQueue: [
                { id: 'remote-3', raisedHandTimestamp: 100 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2', 'remote-3' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'remote-2', 'local-1', 'remote-3', 'remote-1' ]);
    });

    it('places dominant speaker first even when local participant is missing', () => {
        const state = createParticipantsState({
            dominantSpeaker: 'remote-2',
            raisedHandsQueue: [
                { id: 'remote-3', raisedHandTimestamp: 100 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2', 'remote-3' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'remote-2', 'remote-3', 'remote-1' ]);
    });

    it('keeps dominant speaker in raised-hand queue order when they also have a raised hand', () => {
        const state = createParticipantsState({
            dominantSpeaker: 'remote-2',
            local: { id: 'local-1', local: true },
            raisedHandsQueue: [
                { id: 'remote-3', raisedHandTimestamp: 100 },
                { id: 'remote-2', raisedHandTimestamp: 200 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2', 'remote-3' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'local-1', 'remote-3', 'remote-2', 'remote-1' ]);
    });

    it('does not duplicate local participant when local is dominant speaker', () => {
        const state = createParticipantsState({
            dominantSpeaker: 'local-1',
            local: { id: 'local-1', local: true },
            raisedHandsQueue: [
                { id: 'remote-2', raisedHandTimestamp: 100 }
            ],
            remoteParticipants: [ 'remote-1', 'remote-2' ]
        });

        expect(getSortedParticipantIds(state)).toEqual([ 'local-1', 'remote-2', 'remote-1' ]);
    });
});
