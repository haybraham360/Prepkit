import Link from "next/link";
import { ChevronsRight, FileText, Layers, MessagesSquare, Sparkles } from "lucide-react";
import { HeroDeck } from "@/components/hero-deck";
import { LinkButton, buttonClass } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { loadSamples } from "./actions";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth/session";

export default async function Landing() {
  const user = await getCurrentUser();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <LinkButton href="/dashboard" size="sm">
            {user ? "Open my Prep Spaces" : "Get started"}
          </LinkButton>
        </nav>
      </header>

      <section className="relative overflow-hidden rounded-[40px] bg-panel shadow-soft">
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-bg-deep/70 to-transparent" aria-hidden />
        <div className="relative grid items-center gap-6 px-6 pb-10 pt-8 sm:px-12 md:grid-cols-[1.05fr_1fr] md:py-16 [&>*]:min-w-0">
          <div className="stagger order-2 md:order-1">
            <h1 className="text-[40px] font-bold leading-[1.05] tracking-tight text-ink sm:text-[56px]">
              Give it your notes.
              <br />
              Walk in ready.
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              Drop in a job description, lecture notes or a past paper. PrepKit turns it into flashcards and quizzes, then interviews you like the real
              thing and shows you what a strong answer sounds like. No sign-up: what you add stays private to your browser.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/prep/new"
                className="group flex h-16 items-center gap-4 rounded-full bg-ink p-2 pr-8 text-lg font-semibold text-on-ink transition hover:bg-ink-soft"
              >
                <span className="grid size-12 place-items-center rounded-full bg-panel text-ink transition group-hover:translate-x-1">
                  <ChevronsRight className="size-6" aria-hidden />
                </span>
                Start preparing
              </Link>
              <form action={loadSamples}>
                <button className={buttonClass("outline", "lg")}>Try it with sample notes</button>
              </form>
            </div>
          </div>
          <div className="order-1 mx-auto w-[300px] sm:w-[380px] md:order-2 md:w-full md:max-w-[460px]">
            <HeroDeck />
          </div>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="max-w-xl text-3xl font-bold tracking-tight">From a pile of material to a full rehearsal in three steps</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: FileText, title: "Add your material", body: "PDFs, Word docs, Markdown or pasted text. No material yet? Tell it the role or subject and it plans the essentials." },
            { icon: Layers, title: "Get your study kit", body: "A topic map, plain-language breakdowns, a must-know list and flashcards — every point linked to the page it came from." },
            { icon: MessagesSquare, title: "Rehearse for real", body: "Quizzes graded on meaning, plus mock interviews and oral exams that ask follow-ups, score you and show model answers." },
          ].map((s, i) => (
            <li key={s.title} className="rounded-[28px] bg-panel p-6 shadow-soft">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-violet-soft text-violet">
                  <s.icon className="size-5" aria-hidden />
                </span>
                <span className="text-sm font-semibold text-muted">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16 grid gap-4 lg:grid-cols-[1.2fr_1fr] [&>*]:min-w-0">
        <div className="rounded-[28px] bg-panel p-6 shadow-soft">
          <h3 className="text-xl font-bold">A mock interview that pushes back</h3>
          <p className="mt-1 text-muted">One question at a time, follow-ups when you're vague, and honest feedback after each answer.</p>
          <div className="mt-5 space-y-3 text-[15px]">
            <div className="max-w-[85%] rounded-3xl rounded-tl-md bg-panel-soft px-4 py-3">
              Can you explain what <code className="rounded bg-violet-soft px-1">useEffect</code>’s dependency array does, and when it causes bugs?
            </div>
            <div className="ml-auto max-w-[85%] rounded-3xl rounded-tr-md bg-ink px-4 py-3 text-on-ink">
              It tells React when to re-run the effect. An empty array runs it once; leaving it out runs it after every render…
            </div>
            <div className="rounded-3xl border border-line p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Feedback</span>
                <span className="rounded-full bg-mint-soft px-2.5 py-1 text-xs font-bold text-mint">4.2 / 5</span>
              </div>
              <p className="mt-1 text-sm text-muted">Accurate and clear. Missing: stale closures, and how a cleanup function prevents race conditions.</p>
            </div>
          </div>
        </div>
        <div className="grid gap-4">
          <div className="rounded-[28px] bg-ink p-6 text-on-ink shadow-soft">
            <Sparkles className="size-6 opacity-80" aria-hidden />
            <h3 className="mt-3 text-xl font-bold">Grounded in your material</h3>
            <p className="mt-1 opacity-80">
              Every card, key point and question cites its source. Anything from general knowledge is clearly labelled, so you know what to trust.
            </p>
          </div>
          <div className="rounded-[28px] bg-panel p-6 shadow-soft">
            <h3 className="text-xl font-bold">Built for every kind of test</h3>
            <ul className="mt-3 space-y-2 text-muted">
              <li><strong className="text-ink">Developers</strong> — technical, system design and behavioral rounds</li>
              <li><strong className="text-ink">Students</strong> — oral exams, quizzes and spaced-repetition flashcards</li>
              <li><strong className="text-ink">Certifications</strong> — coverage of every objective, weak-area drilling</li>
            </ul>
          </div>
        </div>
      </section>

      <footer className="mt-16 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <Logo small />
        <p>Study calmly. Practise honestly.</p>
      </footer>
    </div>
  );
}
