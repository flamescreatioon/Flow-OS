import { sanitizeNextPath } from '@/features/next-path';

describe('sanitizeNextPath', () => {
  it('accepts same-application absolute paths', () => {
    expect(sanitizeNextPath('/invitations/token-1')).toBe('/invitations/token-1');
    expect(sanitizeNextPath('/dashboard')).toBe('/dashboard');
  });

  it('returns null for empty or missing values', () => {
    expect(sanitizeNextPath(null)).toBeNull();
    expect(sanitizeNextPath(undefined)).toBeNull();
    expect(sanitizeNextPath('')).toBeNull();
  });

  it('rejects external and protocol-relative targets', () => {
    expect(sanitizeNextPath('https://evil.example/phish')).toBeNull();
    expect(sanitizeNextPath('//evil.example')).toBeNull();
    expect(sanitizeNextPath('javascript:alert(1)')).toBeNull();
  });

  it('rejects backslash tricks', () => {
    expect(sanitizeNextPath('/\\evil.example')).toBeNull();
  });
});
