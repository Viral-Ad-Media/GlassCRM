import { useState } from "react";
import { currency, stages } from "../shared";

const examples = [
  {
    name: "Amina Bello",
    company: "Cedar Studio",
    title: "Brand rollout",
    stage: "proposal",
    value: 4800,
    next: "Review the proposal",
  },
  {
    name: "Leo Mensah",
    company: "Northline Coffee",
    title: "Retail launch",
    stage: "qualified",
    value: 3200,
    next: "Book a discovery call",
  },
  {
    name: "Maya Okafor",
    company: "Harvest House",
    title: "New website",
    stage: "won",
    value: 6200,
    next: "Hand off to delivery",
  },
];

export function Demo() {
  const [view, setView] = useState<"pipeline" | "leads" | "follow-ups">(
    "pipeline",
  );
  return (
    <main className="min-h-screen max-w-6xl mx-auto p-5 sm:p-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <a className="font-bold text-xl" href="/">
          GlassCRM
        </a>
        <a className="btn" href="/login">
          Sign in
        </a>
      </header>
      <div>
        <h1 className="text-3xl font-semibold">Sample workspace</h1>
        <p>
          Explore a sales pipeline, lead records, and follow-ups with sample
          data.
        </p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Demo views">
        {(["pipeline", "leads", "follow-ups"] as const).map((tab) => (
          <button
            key={tab}
            className={
              view === tab ? "btn capitalize" : "btn btn-quiet capitalize"
            }
            aria-pressed={view === tab}
            onClick={() => setView(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>
      {view === "pipeline" ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {stages.map((stage) => (
            <section className="card space-y-3" key={stage.id}>
              <h2 className="font-semibold">{stage.name}</h2>
              {examples
                .filter((item) => item.stage === stage.id)
                .map((item) => (
                  <div key={item.title}>
                    <p className="font-semibold">{item.title}</p>
                    <p>
                      {item.company} · {currency(item.value)}
                    </p>
                    <p>{item.next}</p>
                  </div>
                ))}
              {!examples.some((item) => item.stage === stage.id) && (
                <p>No deals</p>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-3 gap-4">
          {examples.map((item) => (
            <article className="card" key={item.title}>
              <h2 className="font-semibold">
                {view === "leads" ? item.name : item.next}
              </h2>
              <p>{item.company}</p>
              <p>{item.title}</p>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
