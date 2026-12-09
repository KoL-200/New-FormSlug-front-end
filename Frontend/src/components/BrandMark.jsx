import { Shapes } from 'lucide-react';

export function BrandMark({ light = false, onClick, href = '/' }) {
  return (
    <a
      className={`fs-brand${light ? ' fs-brand-light' : ''}`}
      href={href}
      onClick={(event) => {
        if (onClick) {
          event.preventDefault();
          onClick();
        }
      }}
      aria-label="FormSlug home"
    >
      <span className="fs-brand-mark" aria-hidden="true">
        <Shapes size={17} strokeWidth={2.2} />
      </span>
      <span>formslug</span>
    </a>
  );
}
