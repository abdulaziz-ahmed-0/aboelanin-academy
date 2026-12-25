/**
 * A group under a heading that opens and closes.
 *
 * The header row is the toggle: it is a real button, so Enter and Space work,
 * aria-expanded says what state it is in, and the chevron rotates. The body
 * animates its own height, so nothing below it jumps. A collapsed group still
 * shows its name and its meta line, so it stays readable at a glance.
 */
export default function Collapsible({ id, title, meta, open, onToggle, children, level = 2 }) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className="collapse-group">
      <button
        type="button"
        className="collapse-head"
        onClick={onToggle}
        aria-expanded={Boolean(open)}
        aria-controls={`collapse-${id}`}
      >
        <span className={`chev ${open ? 'is-open' : ''}`} aria-hidden="true">▾</span>
        <Heading>{title}</Heading>
        {meta ? <span className="collapse-meta">{meta}</span> : null}
      </button>
      <div className="collapse-wrap" data-open={Boolean(open)} id={`collapse-${id}`}>
        <div>{children}</div>
      </div>
    </section>
  );
}
