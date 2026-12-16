import { Check } from "lucide-react";

/**
 * Landing-page artwork: three real PrepKit cards fanned out, a quiz question, interview
 * feedback and a flashcard, so the first thing people see is what they'll actually use.
 */
export function HeroDeck() {
  return (
    <div className="relative mx-auto w-full max-w-[440px] sm:aspect-square" aria-hidden>
      {/* quiz question */}
      <div className="deck-card absolute hidden sm:block left-[0%] top-[8%] w-[58%] rotate-[-7deg] rounded-[26px] bg-coral-soft p-5 shadow-soft">
        <p className="text-xs font-bold text-coral">Quiz · Respiration</p>
        <p className="mt-2 text-[15px] font-semibold leading-snug text-ink">Which organelle releases energy from glucose?</p>
        <div className="mt-3 space-y-1.5 text-sm">
          <p className="rounded-xl bg-panel/80 px-3 py-1.5 text-ink-soft">Ribosome</p>
          <p className="flex items-center justify-between rounded-xl bg-mint px-3 py-1.5 font-semibold text-white">
            Mitochondria <Check className="size-4" />
          </p>
          <p className="rounded-xl bg-panel/80 px-3 py-1.5 text-ink-soft">Nucleus</p>
        </div>
      </div>

      {/* interview feedback */}
      <div className="deck-card absolute hidden sm:block right-[-2%] top-[22%] w-[50%] rotate-[6deg] rounded-[26px] bg-ink p-5 text-on-ink shadow-soft">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-on-ink/60">Mock interview</p>
          <span className="rounded-full bg-mint px-2 py-0.5 text-xs font-bold text-white">4.2 / 5</span>
        </div>
        <p className="mt-2 text-[15px] leading-snug">Clear and accurate. Next time, mention how the cleanup function prevents race conditions.</p>
      </div>

      {/* flashcard */}
      <div className="deck-card relative w-full rotate-[-2deg] sm:absolute sm:bottom-[0%] sm:left-[14%] sm:w-[64%] rounded-[28px] bg-panel p-6 shadow-[0_30px_60px_-24px_rgb(91_62_220/0.45)] ring-1 ring-line">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-muted">Cell Structure</span>
          <span className="rounded-full bg-violet-soft px-2 py-0.5 text-violet">Term</span>
        </div>
        <p className="mt-6 text-2xl font-bold text-ink">Nucleus</p>
        <p className="mt-1 text-sm text-muted">Controls the cell and holds its DNA.</p>
        <div className="mt-6 grid grid-cols-4 gap-1.5 text-center text-xs font-bold">
          <span className="rounded-xl bg-coral-soft py-2 text-coral">Again</span>
          <span className="rounded-xl bg-amber-soft py-2 text-[#8a6207]">Hard</span>
          <span className="rounded-xl bg-violet py-2 text-white">Good</span>
          <span className="rounded-xl bg-mint-soft py-2 text-mint">Easy</span>
        </div>
      </div>
    </div>
  );
}
