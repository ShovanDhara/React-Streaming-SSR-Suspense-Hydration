import { useState } from 'react';

export function DeferredPanel({ title, children }: { title: string; children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  return (
    <section className="panel" aria-label={title}>
      <h2>{title}</h2>
      <p>{children}</p>
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        Interactive counter: <output>{count}</output>
      </button>
    </section>
  );
}
