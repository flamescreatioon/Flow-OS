import { toPaginated } from '@/utils/pagination';

describe('toPaginated', () => {
  it('flattens the Laravel meta envelope', () => {
    expect(
      toPaginated({
        data: [{ id: '1' }],
        meta: { current_page: 2, last_page: 7, per_page: 25, total: 151 },
      }),
    ).toEqual({
      data: [{ id: '1' }],
      current_page: 2,
      last_page: 7,
      per_page: 25,
      total: 151,
    });
  });

  it('falls back to sane defaults when meta is missing', () => {
    expect(toPaginated({ data: [1, 2, 3] })).toEqual({
      data: [1, 2, 3],
      current_page: 1,
      last_page: 1,
      per_page: 25,
      total: 3,
    });
  });
});
