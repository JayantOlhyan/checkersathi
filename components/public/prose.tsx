export function Prose({ title, intro, sections }: { title: string; intro?: string; sections: [string, React.ReactNode, string?][] }) {
  return (
    <article className="wrap max-w-3xl py-12 lg:py-20">
      <h1 className="text-[clamp(2rem,1.4rem+2.4vw,3.2rem)]">{title}</h1>
      {intro && <p className="mt-4 text-lg text-soft">{intro}</p>}
      {sections.map(([h, body, id]) => <section key={h} id={id} className="mt-10"><h2 className="text-2xl">{h}</h2><div className="mt-3 grid gap-3">{typeof body === "string" ? <p>{body}</p> : body}</div></section>)}
    </article>
  );
}
