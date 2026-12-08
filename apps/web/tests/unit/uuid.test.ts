import { isUuid, isUuidV7, uuidv7 } from '@/lib/uuid';

describe('uuidv7', () => {
  it('produces a well-formed version 7 UUID', () => {
    const value = uuidv7(Date.parse('2026-12-07T10:00:00.000Z'));

    expect(isUuid(value)).toBe(true);
    expect(isUuidV7(value)).toBe(true);
    expect(value).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('encodes the timestamp in the leading 48 bits', () => {
    const at = Date.parse('2026-12-07T10:00:00.000Z');
    const prefix = uuidv7(at).replace(/-/g, '').slice(0, 12);

    expect(parseInt(prefix, 16)).toBe(at);
  });

  it('sorts later timestamps after earlier ones', () => {
    const earlier = uuidv7(1_800_000_000_000);
    const later = uuidv7(1_800_000_000_001);

    expect(earlier < later).toBe(true);
  });

  it('does not repeat an ID within the same millisecond', () => {
    const at = Date.now();
    const ids = new Set(Array.from({ length: 50 }, () => uuidv7(at)));

    expect(ids.size).toBe(50);
  });

  it('rejects a version 4 UUID as version 7', () => {
    expect(isUuidV7('f47ac10b-58cc-4372-a567-0e02b2c3d479')).toBe(false);
    expect(isUuidV7('not-a-uuid')).toBe(false);
  });
});
