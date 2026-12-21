import { DeferredPanel } from './DeferredPanel';

export default function LazyReviews() {
  return <DeferredPanel title="Lazy reviews">This component is code-split and loaded on demand.</DeferredPanel>;
}
