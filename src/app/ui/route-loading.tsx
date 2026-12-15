export function RouteLoading({ title, message }: { title: string; message: string }) {
  return (
    <section className="schedule-page route-loading" aria-busy="true">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">LOADING</p>
          <h1>{title}</h1>
        </div>
      </div>
      <div className="admin-card route-loading-card" role="status" aria-live="polite">
        <span className="route-loading-spinner" aria-hidden="true" />
        <p>{message}</p>
      </div>
    </section>
  );
}
