"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { OwlMascot, type OwlMood } from "@/components/owl-mascot";
import { HelpIcons } from "@/components/help-icons";
import { ProgressBar } from "@/components/progress-bar";
import { TryAgainCard } from "@/components/try-again-card";
import { useSound } from "@/components/sound-provider";
import { burstConfetti, levelUpConfetti } from "@/lib/confetti";
import { QUESTION_TYPE_LABELS } from "@/lib/types";
import type { AnswerResult, HelpsRemaining, LevelSlug, PublicQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";
import { submitAnswer, useHelp } from "@/server/actions/game";

type LevelInfo = {
  slug: LevelSlug;
  title: string;
  badgeEmoji: string;
  accent: string;
  checkpointTarget: number;
  checkpointTotal: number;
  rewardXp: number;
};

type Props = {
  level: LevelInfo;
  sessionId: string;
  question: PublicQuestion | null;
  initialCorrectCount: number;
  initialTotal: number;
  status: "active" | "passed" | "failed";
  helps: HelpsRemaining;
  streak: number;
};

export function PlayClient({
  level,
  sessionId,
  question: initialQuestion,
  initialCorrectCount,
  initialTotal,
  status,
  helps: initialHelps,
  streak,
}: Props) {
  const { play } = useSound();

  const [question, setQuestion] = useState<PublicQuestion | null>(initialQuestion);
  const [correctCount, setCorrectCount] = useState(initialCorrectCount);
  const [total] = useState(initialTotal);
  const [answered, setAnswered] = useState(initialQuestion?.order ?? initialTotal);

  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [usedHelp, setUsedHelp] = useState<"hint" | "fifty_fifty" | null>(null);
  const [helps, setHelps] = useState<HelpsRemaining>(initialHelps);
  const [mood, setMood] = useState<OwlMood>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [finished, setFinished] = useState(status !== "active");
  const [passed, setPassed] = useState(status === "passed");
  const [unlocked, setUnlocked] = useState<AnswerResult["unlocked"] | null>(null);
  const [levelUpOpen, setLevelUpOpen] = useState(false);

  const revealed = result !== null;

  // A short fanfare the moment the checkpoint result screen appears.
  useEffect(() => {
    if (finished && passed) play("complete");
  }, [finished, passed, play]);

  /* ---------------------------------------------------------------------- */
  /*  Answer                                                                */
  /* ---------------------------------------------------------------------- */
  async function handleSelect(optionId: string) {
    if (!question || revealed || busy) return;
    setBusy(true);
    setError(null);
    setSelected(optionId);
    play("click");

    const res = await submitAnswer({
      sessionId,
      questionId: question.id,
      selectedOptionId: optionId,
      timeMs: 0,
      usedHelp: usedHelp ?? undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setSelected(null);
      return;
    }

    const data = res.data;
    setResult(data);
    setCorrectCount(data.correctCount);
    setAnswered(data.totalAnswered);

    if (data.correct) {
      setMood("happy");
      play("correct");
      void burstConfetti();
    } else {
      setMood("sad");
      play("wrong");
    }

    if (data.checkpointMet) setPassed(true);

    if (data.unlocked) {
      setUnlocked(data.unlocked);
      play("levelup");
      void levelUpConfetti();
      setLevelUpOpen(true);
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Helps                                                                 */
  /* ---------------------------------------------------------------------- */
  async function spendHelp(which: "hint" | "fifty_fifty" | "skip") {
    if (!question || busy) return;
    if (helps.total <= 0) {
      setError("You have used all 3 helps for today. Fresh ones tomorrow!");
      return;
    }
    setBusy(true);
    setError(null);
    play("help");

    const res = await useHelp({ sessionId, questionId: question.id, help: which });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const data = res.data;
    setHelps(data.helpsRemaining);

    if (data.kind === "hint") {
      setHint(data.hint);
      setUsedHelp("hint");
    } else if (data.kind === "fifty_fifty") {
      const kept = new Set(data.optionIds);
      setEliminated(question.options.filter((o) => !kept.has(o.id)).map((o) => o.id));
      setUsedHelp("fifty_fifty");
    } else {
      // skip — move on
      setSelected(null);
      setHint(null);
      setEliminated([]);
      setUsedHelp(null);
      setMood("idle");
      advance(data.nextQuestion);
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Advance / finish                                                      */
  /* ---------------------------------------------------------------------- */
  function advance(next: PublicQuestion | null) {
    setResult(null);
    setSelected(null);
    setHint(null);
    setEliminated([]);
    setUsedHelp(null);
    setMood("idle");
    if (!next) {
      setQuestion(null);
      setFinished(true);
    } else {
      play("whoosh");
      setQuestion(next);
      setAnswered(next.order);
    }
  }

  function handleNext() {
    if (!result) return;
    if (result.sessionComplete && !result.nextQuestion) {
      setPassed(result.checkpointMet);
      setQuestion(null);
      setFinished(true);
      setResult(null);
      return;
    }
    advance(result.nextQuestion);
  }

  /* ---------------------------------------------------------------------- */
  /*  Finished screens                                                      */
  /* ---------------------------------------------------------------------- */
  if (finished || !question) {
    if (passed) {
      return (
        <>
          <section className="card animate-pop-in mt-2 p-6 text-center">
            <div className="flex justify-center">
              <OwlMascot mood="celebrate" size={140} />
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold">Checkpoint met! 🎉</h1>
            <p className="mx-auto mt-2 max-w-md font-semibold muted">
              You got {correctCount} of {level.checkpointTarget} needed on {level.title}. Brilliant work!
            </p>

            {unlocked ? (
              <div className="mx-auto mt-4 max-w-xs rounded-3xl bg-gradient-to-br from-amber-300 to-orange-500 p-4 text-slate-900 shadow-pop">
                <p className="text-sm font-extrabold uppercase tracking-wide">New level unlocked</p>
                <p className="mt-1 text-2xl font-extrabold">
                  {unlocked.badgeEmoji} {unlocked.title}
                </p>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              {unlocked ? (
                <Link href={`/play/${unlocked.slug}`} className="btn-sunny focus-ring">
                  ➡️ Play {unlocked.title}
                </Link>
              ) : null}
              <Link href="/map" className="btn-primary focus-ring">
                🗺️ Back to the map
              </Link>
            </div>
            <p className="mt-3 text-sm muted">Come back tomorrow to keep your 🔥 streak going.</p>
          </section>

          <LevelUpModal
            open={levelUpOpen}
            unlocked={unlocked}
            onClose={() => setLevelUpOpen(false)}
          />
        </>
      );
    }

    return (
      <TryAgainCard
        levelTitle={level.title}
        correctCount={correctCount}
        target={level.checkpointTarget}
        streak={streak}
      />
    );
  }

  /* ---------------------------------------------------------------------- */
  /*  Playing                                                               */
  /* ---------------------------------------------------------------------- */
  const typeMeta = QUESTION_TYPE_LABELS[question.type];

  return (
    <>
      {/* Top bar */}
      <section className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "token-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl",
                level.accent,
              )}
              aria-hidden
            >
              {level.badgeEmoji}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-extrabold leading-none">{level.title}</p>
              <p className="text-xs font-bold muted">Question {Math.min(answered + 1, total)} of {total}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wide muted">Helps</p>
            <HelpIcons helps={helps} size="sm" className="mt-1 justify-end" />
          </div>
        </div>

        {/* Question progress */}
        <ProgressBar
          value={answered}
          max={total}
          tone="brand"
          className="mt-3"
          label={`Question ${Math.min(answered, total)} of ${total} answered`}
        />

        {/* Checkpoint progress */}
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="muted">🎯 Checkpoint</span>
            <span className={passed ? "text-emerald-600 dark:text-emerald-300" : "muted"}>
              {correctCount} of {level.checkpointTarget} correct to pass
            </span>
          </div>
          <ProgressBar
            value={correctCount}
            max={level.checkpointTarget}
            tone="mint"
            className="mt-1.5"
            label="Correct answers toward the checkpoint"
          />
        </div>
      </section>

      {/* Question card */}
      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-grape/15 text-purple-800 dark:text-purple-200">
            {typeMeta.emoji} {typeMeta.label}
          </span>
          <span className="chip bg-black/5 text-[rgb(var(--ink))] dark:bg-white/10">
            {"★".repeat(question.difficulty)}
          </span>
        </div>

        <div className="mt-4 flex justify-center">
          <OwlMascot mood={mood} size={104} />
        </div>

        {question.imageUrl ? (
          // Question illustrations come from Vercel Blob.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={question.imageUrl}
            alt="Illustration for the puzzle"
            loading="lazy"
            className="mx-auto mt-2 h-40 w-full max-w-xs rounded-3xl object-cover ring-1 ring-black/5 dark:ring-white/10"
          />
        ) : null}

        <h2 className="mt-3 text-center font-display text-xl font-extrabold leading-snug sm:text-2xl">
          {question.prompt}
        </h2>

        <AnimatePresence>
          {hint ? (
            <motion.p
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 rounded-2xl bg-amber-100 p-3 text-center text-sm font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
            >
              💡 {hint}
            </motion.p>
          ) : null}
        </AnimatePresence>

        {/* Options (or the 4 Pics 1 Word board) */}
        {question.type === "four_pics" ? (
          <FourPicsBoard
            key={question.id}
            question={question}
            revealed={revealed}
            busy={busy}
            onSubmit={handleSelect}
          />
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {question.options.map((option) => {
            const isCorrect = revealed && result?.correctOptionId === option.id;
            const isWrongPick = revealed && selected === option.id && !isCorrect;
            const isEliminated = eliminated.includes(option.id);
            const dimmed = revealed && !isCorrect && !isWrongPick;

            return (
              <button
                key={option.id}
                type="button"
                disabled={busy || revealed || isEliminated}
                onClick={() => handleSelect(option.id)}
                className={cn(
                  "tile-3d flex min-h-[60px] items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-bold",
                  "focus-ring disabled:cursor-default",
                  !revealed &&
                    !isEliminated &&
                    "border-black/10 bg-[rgb(var(--surface-2))] hover:border-brand-400 dark:border-white/15",
                  isEliminated && "border-black/5 bg-[rgb(var(--surface-2))] opacity-40 line-through dark:border-white/10",
                  isCorrect && "border-emerald-400 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-50",
                  isWrongPick && "border-rose-400 bg-rose-100 text-rose-900 dark:bg-rose-500/25 dark:text-rose-50",
                  dimmed && "opacity-50",
                )}
              >
                {option.glyph ? (
                  <span className="text-2xl" aria-hidden>
                    {option.glyph}
                  </span>
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-sm uppercase dark:bg-white/10">
                    {option.id}
                  </span>
                )}
                <span className="flex-1">{option.label}</span>
                {isCorrect ? <span aria-hidden>✅</span> : null}
                {isWrongPick ? <span aria-hidden>❌</span> : null}
              </button>
            );
            })}
          </div>
        )}

        {/* Explanation */}
        <AnimatePresence>
          {result ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "mt-4 rounded-2xl p-4",
                result.correct
                  ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-50"
                  : "bg-rose-50 text-rose-900 dark:bg-rose-500/15 dark:text-rose-50",
              )}
              role="status"
            >
              <p className="font-display text-lg font-extrabold">
                {result.correct ? "Correct! 🎉" : "Not quite 😅"}
                {result.xpAwarded > 0 ? (
                  <span className="ml-2 text-sm font-bold">+{result.xpAwarded} XP</span>
                ) : null}
              </p>
              <p className="mt-1 text-sm font-semibold">{result.explanation}</p>
              {question.type === "four_pics" ? (
                <p className="mt-1 text-sm font-bold">
                  The word was <span className="uppercase tracking-wide">{result.correctOptionId}</span>.
                </p>
              ) : null}
              <button type="button" onClick={handleNext} className="btn-primary focus-ring mt-3 w-full">
                {result.sessionComplete && !result.nextQuestion ? "See my results" : "Next question →"}
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Helps */}
        {!revealed ? (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <HelpButton
              emoji="💡"
              label="Hint"
              disabled={busy || helps.total <= 0 || hint !== null}
              onClick={() => spendHelp("hint")}
            />
            <HelpButton
              emoji="✂️"
              label="50/50"
              disabled={busy || helps.total <= 0 || eliminated.length > 0 || question.type === "four_pics"}
              onClick={() => spendHelp("fifty_fifty")}
            />
            <HelpButton
              emoji="⏭️"
              label="Skip"
              disabled={busy || helps.total <= 0}
              onClick={() => spendHelp("skip")}
            />
          </div>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-2xl bg-rose-100 p-3 text-center text-sm font-bold text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
            {error}
          </p>
        ) : null}
      </section>

      <LevelUpModal open={levelUpOpen} unlocked={unlocked} onClose={() => setLevelUpOpen(false)} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Small pieces                                                              */
/* -------------------------------------------------------------------------- */

/**
 * The "4 Pics 1 Word" board: a 2×2 grid of clue pictures, a row of letter
 * slots and a shuffled letter bank. The student taps letters to spell a word,
 * then checks it — the assembled word is validated on the server.
 */
function FourPicsBoard({
  question,
  revealed,
  busy,
  onSubmit,
}: {
  question: PublicQuestion;
  revealed: boolean;
  busy: boolean;
  onSubmit: (word: string) => void;
}) {
  const images = question.imageUrls ?? [];
  const textClues =
    images.length === 0 && question.imagePrompt
      ? question.imagePrompt.split("|").map((s) => s.trim()).filter(Boolean)
      : [];
  const letters = question.letters ?? [];
  const slotCount = question.wordLength ?? 0;
  const { play } = useSound();

  const [picked, setPicked] = useState<(number | null)[]>(() =>
    Array.from({ length: slotCount }, () => null),
  );

  const used = new Set(picked.filter((i): i is number => i !== null));
  const word = picked.map((i) => (i === null ? "" : letters[i])).join("");
  const full = slotCount > 0 && picked.every((i) => i !== null);
  const interactive = !revealed && !busy;

  function placeLetter(index: number) {
    if (!interactive || used.has(index)) return;
    play("pop");
    setPicked((prev) => {
      const slot = prev.findIndex((value) => value === null);
      if (slot === -1) return prev;
      const next = [...prev];
      next[slot] = index;
      return next;
    });
  }

  function clearSlot(slot: number) {
    if (!interactive) return;
    play("pop");
    setPicked((prev) => {
      const next = [...prev];
      next[slot] = null;
      return next;
    });
  }

  function clearAll() {
    if (!interactive) return;
    setPicked(Array.from({ length: slotCount }, () => null));
  }

  return (
    <div className="mt-4" aria-label="Four pictures, one word">
      {/* Four clue pictures (or text clues when no images are available) */}
      <div className="grid grid-cols-2 gap-2">
        {images.length > 0
          ? images.map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={url}
                alt={`Clue ${i + 1}`}
                loading="lazy"
                className="aspect-square w-full rounded-2xl object-cover ring-1 ring-black/5 dark:ring-white/10"
              />
            ))
          : textClues.map((clue, i) => (
              <div
                key={i}
                className="token-3d flex aspect-square w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-300 p-3 text-center dark:from-brand-700 dark:to-brand-900"
              >
                <span className="text-2xl" aria-hidden>
                  🖼️
                </span>
                <p className="mt-1 text-xs font-bold leading-snug text-[rgb(var(--ink))] dark:text-white">
                  {clue}
                </p>
              </div>
            ))}
      </div>

      {/* Letter slots */}
      <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label="Your answer">
        {picked.map((tileIndex, slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => clearSlot(slot)}
            disabled={!interactive || tileIndex === null}
            aria-label={tileIndex === null ? `Empty slot ${slot + 1}` : `Slot ${slot + 1}: ${letters[tileIndex]}, tap to remove`}
            className={cn(
              "focus-ring flex h-11 w-9 items-center justify-center rounded-xl border-2 text-xl font-extrabold uppercase transition",
              tileIndex === null
                ? "tile-3d border-dashed border-black/20 bg-[rgb(var(--surface-2))] dark:border-white/25"
                : "token-3d border-transparent bg-gradient-to-br from-brand-400 to-brand-600 text-white",
            )}
          >
            {tileIndex === null ? "" : letters[tileIndex]}
          </button>
        ))}
      </div>

      {/* Letter bank */}
      <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label="Letter bank">
        {letters.map((letter, index) => {
          const isUsed = used.has(index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => placeLetter(index)}
              disabled={!interactive || isUsed}
              aria-label={`Letter ${letter}`}
              className={cn(
                "tile-3d focus-ring flex h-11 w-9 items-center justify-center rounded-xl border-2 text-xl font-extrabold uppercase disabled:cursor-default",
                isUsed
                  ? "border-transparent bg-[rgb(var(--surface-2))] opacity-25"
                  : "border-black/10 bg-[rgb(var(--surface))] dark:border-white/15",
              )}
            >
              {letter}
            </button>
          );
        })}
      </div>

      {!revealed ? (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={clearAll}
            disabled={busy || picked.every((value) => value === null)}
            className="btn-ghost focus-ring flex-1"
          >
            🧹 Clear
          </button>
          <button
            type="button"
            onClick={() => onSubmit(word)}
            disabled={busy || !full}
            className="btn-primary focus-ring flex-[2]"
          >
            Check word
          </button>
        </div>
      ) : null}
    </div>
  );
}

function HelpButton({
  emoji,
  label,
  disabled,
  onClick,
}: {
  emoji: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="btn-ghost focus-ring flex-col !gap-0 !py-2 text-sm"
    >
      <span className="text-xl" aria-hidden>
        {emoji}
      </span>
      {label}
    </button>
  );
}

function LevelUpModal({
  open,
  unlocked,
  onClose,
}: {
  open: boolean;
  unlocked: AnswerResult["unlocked"] | null;
  onClose: () => void;
}) {
  const router = useRouter();
  if (!unlocked) return null;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            className="card w-full max-w-sm p-6 text-center"
            initial={{ scale: 0.8, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <OwlMascot mood="celebrate" size={120} />
            </div>
            <p className="mt-2 font-display text-sm font-extrabold uppercase tracking-widest text-brand-500">
              New level unlocked
            </p>
            <h2 className="mt-1 font-display text-3xl font-extrabold">
              {unlocked.badgeEmoji} {unlocked.title}
            </h2>
            <p className="mt-2 text-sm font-semibold muted">
              You earned a new badge. Ready for a bigger challenge?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                className="btn-sunny focus-ring"
                onClick={() => {
                  onClose();
                  router.push(`/play/${unlocked.slug}`);
                }}
              >
                Play {unlocked.title} now
              </button>
              <button type="button" className="btn-ghost focus-ring" onClick={onClose}>
                Stay on this level
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
