import { describe, expect, it } from 'vitest';
import { creativeSessionLink } from './packetSessionLink';

describe('creativeSessionLink', () => {
  it('recognises a creative session link', () => {
    expect(creativeSessionLink('https://soleiacreative.app/creative/creative-mx9fsjtp-gdl61t'))
      .toBe('https://soleiacreative.app/creative/creative-mx9fsjtp-gdl61t');
  });

  it('accepts a bare path', () => {
    expect(creativeSessionLink('/creative/creative-abc123/'))
      .toBe('https://soleiacreative.app/creative/creative-abc123');
  });

  it('leaves guide links alone', () => {
    expect(creativeSessionLink('https://soleiacreative.app/creative-guide')).toBeNull();
    expect(creativeSessionLink('https://soleiacreative.app/creative-guide/services')).toBeNull();
    expect(creativeSessionLink('https://soleiacreative.app/creative-guide#screens')).toBeNull();
  });

  it('ignores empty and unrelated values', () => {
    expect(creativeSessionLink(null)).toBeNull();
    expect(creativeSessionLink('')).toBeNull();
    expect(creativeSessionLink('https://soleiacreative.app/creative')).toBeNull();
    expect(creativeSessionLink('https://soleiacreative.app/creative/abc/extra')).toBeNull();
  });
});
