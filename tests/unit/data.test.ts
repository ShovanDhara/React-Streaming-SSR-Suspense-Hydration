import { describe, expect, it } from 'vitest';
import { getProduct, getReviews, getRecommendations } from '../../src/server/data';

describe('demo data providers', () => {
  it('returns a typed product', async () => {
    await expect(getProduct(0)).resolves.toMatchObject({ id: 'p-1', name: 'React Performance Handbook' });
  });
  it('returns reviews', async () => {
    await expect(getReviews(0)).resolves.toHaveLength(2);
  });
  it('returns recommendations', async () => {
    await expect(getRecommendations(0)).resolves.toHaveLength(2);
  });
});
