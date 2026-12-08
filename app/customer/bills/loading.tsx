export default function BillsLoading() {
  return (
    <div className="cx-bill-page">
      <section className="cx-bill-top-banner">
        <div>
          <div className="cx-skel" style={{ width: 210, height: 26, marginBottom: 8 }} />
          <div className="cx-skel" style={{ width: 280, height: 14 }} />
        </div>
      </section>

      <div className="cx-bill-top">
        <section className="cx-bill-card">
          <div className="cx-skel" style={{ width: 150, height: 20, marginBottom: 14 }} />
          <div className="cx-skel" style={{ width: 190, height: 36, marginBottom: 10 }} />
          <div className="cx-skel" style={{ width: "100%", height: 42 }} />
        </section>

        <section className="cx-bill-card">
          <div className="cx-skel" style={{ width: 150, height: 20, marginBottom: 14 }} />
          <div className="cx-bill-tiles">
            <div className="cx-skel" style={{ height: 96 }} />
            <div className="cx-skel" style={{ height: 96 }} />
            <div className="cx-skel" style={{ height: 96 }} />
            <div className="cx-skel" style={{ height: 96 }} />
          </div>
        </section>
      </div>

      <section className="cx-bill-history-card">
        <div className="cx-skel" style={{ width: 200, height: 22, marginBottom: 16 }} />
        <div className="cx-skel" style={{ width: "100%", height: 120 }} />
      </section>
    </div>
  );
}