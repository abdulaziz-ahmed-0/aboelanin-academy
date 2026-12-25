export function Skeleton({ width = '100%', height = 14, radius = 8, style }) {
  return <span className="skeleton" style={{ width, height, borderRadius: radius, ...style }} />;
}

export function SkeletonCards({ count = 6 }) {
  return (
    <div className="grid grid-3">
      {Array.from({ length: count }).map((_, index) => (
        <div className="card" key={index}>
          <Skeleton width="45%" height={16} />
          <div style={{ height: 10 }} />
          <Skeleton width="80%" />
          <div style={{ height: 12 }} />
          <Skeleton height={8} radius={999} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonSubject() {
  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <Skeleton width="35%" height={20} />
        <div style={{ height: 12 }} />
        <Skeleton width="60%" />
      </div>
      {Array.from({ length: 3 }).map((_, index) => (
        <div className="card" key={index} style={{ marginBottom: 12 }}>
          <Skeleton width="40%" height={16} />
          <div style={{ height: 14 }} />
          <Skeleton height={40} />
          <div style={{ height: 8 }} />
          <Skeleton height={40} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonLesson() {
  return (
    <div className="lesson-layout">
      <div>
        <Skeleton height={420} radius={14} />
        <div style={{ height: 16 }} />
        <Skeleton width="50%" height={22} />
        <div style={{ height: 10 }} />
        <Skeleton width="75%" />
      </div>
      <div>
        <div className="card" style={{ marginBottom: 12 }}>
          <Skeleton width="60%" height={16} />
          <div style={{ height: 12 }} />
          <Skeleton height={44} />
        </div>
        <div className="card">
          <Skeleton width="50%" height={16} />
          <div style={{ height: 12 }} />
          <Skeleton height={54} />
        </div>
      </div>
    </div>
  );
}

/** Rows that stand in for a data table while it loads. */
export function SkeletonRows({ count = 6, height = 44 }) {
  return (
    <div className="skeleton-rows" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div className="skeleton-row" key={index}>
          <Skeleton width={`${64 - index * 6}%`} height={height > 40 ? 16 : 13} />
          <Skeleton width={54} height={13} />
        </div>
      ))}
    </div>
  );
}

/** The quiz intro / question screen while its payload loads. */
export function SkeletonQuiz() {
  return (
    <div className="container page" aria-busy="true">
      <div className="page-head">
        <div style={{ flex: 1 }}>
          <Skeleton width="30%" height={12} />
          <div style={{ height: 10 }} />
          <Skeleton width="55%" height={24} />
        </div>
        <Skeleton width={110} height={36} radius={999} />
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <Skeleton width="40%" height={18} />
        <div style={{ height: 10 }} />
        <Skeleton width="70%" />
        <div style={{ height: 16 }} />
        <div className="skeleton-grid-2">
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </div>
      <div className="card">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} style={{ marginBottom: 10 }}>
            <Skeleton height={46} radius={12} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The result screen while the review loads. */
export function SkeletonResult() {
  return (
    <div className="container page" aria-busy="true">
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="skeleton-score">
          <Skeleton width={96} height={96} radius={999} />
          <div style={{ flex: 1 }}>
            <Skeleton width="40%" height={20} />
            <div style={{ height: 10 }} />
            <Skeleton width="65%" />
          </div>
        </div>
      </div>
      <SkeletonRows count={4} height={60} />
    </div>
  );
}

/** Account dashboard while the three calls land. */
export function SkeletonAccount() {
  return (
    <div className="container page" aria-busy="true">
      <div className="page-head">
        <div style={{ flex: 1 }}>
          <Skeleton width="35%" height={24} />
          <div style={{ height: 10 }} />
          <Skeleton width="50%" height={13} />
        </div>
      </div>
      <div className="skeleton-grid-3">
        <Skeleton height={92} radius={14} />
        <Skeleton height={92} radius={14} />
        <Skeleton height={92} radius={14} />
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <Skeleton width="30%" height={16} />
        <div style={{ height: 14 }} />
        <SkeletonRows count={4} />
      </div>
    </div>
  );
}

/** Admin editor / builder form while its meta loads. */
export function SkeletonForm() {
  return (
    <div aria-busy="true">
      <div className="page-head">
        <div style={{ flex: 1 }}>
          <Skeleton width="28%" height={12} />
          <div style={{ height: 10 }} />
          <Skeleton width="48%" height={24} />
        </div>
        <Skeleton width={96} height={38} radius={10} />
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="skeleton-grid-2">
          <div>
            <Skeleton width="30%" height={12} />
            <div style={{ height: 8 }} />
            <Skeleton height={44} radius={10} />
          </div>
          <div>
            <Skeleton width="30%" height={12} />
            <div style={{ height: 8 }} />
            <Skeleton height={44} radius={10} />
          </div>
        </div>
        <div style={{ height: 14 }} />
        <Skeleton width="20%" height={12} />
        <div style={{ height: 8 }} />
        <Skeleton height={90} radius={10} />
      </div>
      <div className="card">
        <Skeleton width="35%" height={16} />
        <div style={{ height: 12 }} />
        <Skeleton height={120} radius={12} />
      </div>
    </div>
  );
}

/** Route-level fallback while a lazy chunk downloads. */
export function SkeletonRoute() {
  return (
    <div className="container page" aria-busy="true">
      <div style={{ height: 6 }} />
      <Skeleton width="42%" height={26} />
      <div style={{ height: 12 }} />
      <Skeleton width="64%" height={14} />
      <div style={{ height: 22 }} />
      <SkeletonCards count={3} />
    </div>
  );
}
