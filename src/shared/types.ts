export interface Product { id: string; name: string; price: number; description: string }
export interface Review { id: string; author: string; body: string }
export interface Recommendation { id: string; name: string }

export interface InitialData {
  product: Product;
  reviews: Review[];
  recommendations: Recommendation[];
  requestId: string;
  serverRenderedAt: string;
}

export type DemoMode = 'normal' | 'mismatch' | 'error';
