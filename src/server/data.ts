import type { Product, Review, Recommendation } from '../shared/types';

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function getProduct(ms = 500): Promise<Product> {
  await delay(ms);
  return { id: 'p-1', name: 'React Performance Handbook', price: 49, description: 'A practical guide to rendering, hydration and browser performance.' };
}

export async function getReviews(ms = 1_500): Promise<Review[]> {
  await delay(ms);
  return [
    { id: 'r-1', author: 'A frontend engineer', body: 'The streaming examples made the rendering lifecycle much easier to reason about.' },
    { id: 'r-2', author: 'Staff engineer', body: 'Useful trade-offs, especially around hydration and request cancellation.' },
  ];
}

export async function getRecommendations(ms = 2_500): Promise<Recommendation[]> {
  await delay(ms);
  return [
    { id: 'rec-1', name: 'Browser Rendering Internals' },
    { id: 'rec-2', name: 'Designing Distributed Frontends' },
  ];
}
