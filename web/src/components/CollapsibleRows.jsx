/**
 * A collapsible group inside an admin table.
 *
 * The group header is its own row and is a real button, so it is keyboard
 * operable and aria-expanded says what state it is in. A collapsed group still
 * shows its name, its count and whether anything inside is unpublished, so the
 * teacher can read the list without opening every group.
 */
export default function CollapsibleRows({ id, title, meta, badge, open, onToggle, colSpan, children }) {
  return (
    <tbody className="group-body" id={`group-${id}`}>
      <tr className="group-row">
        <td colSpan={colSpan}>
          <button
            type="button"
            className="collapse-head group-head"
            onClick={onToggle}
            aria-expanded={Boolean(open)}
            aria-controls={`group-${id}`}
          >
            <span className={`chev ${open ? 'is-open' : ''}`} aria-hidden="true">▾</span>
            <strong>{title}</strong>
            {meta ? <span className="collapse-meta">{meta}</span> : null}
            {badge || null}
          </button>
        </td>
      </tr>
      {open ? children : null}
    </tbody>
  );
}
