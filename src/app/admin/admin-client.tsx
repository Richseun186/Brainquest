"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  type LevelSlug,
  type QuestionOption,
  type QuestionType,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  approveQuestion,
  deleteQuestion,
  saveQuestion,
  toggleQuestionActive,
  uploadQuestionImage,
} from "@/server/actions/admin";

export type AdminLevel = {
  id: string;
  slug: string;
  order: number;
  title: string;
  badgeEmoji: string;
};

export type AdminQuestion = {
  id: string;
  levelId: string;
  levelSlug: string;
  type: QuestionType;
  difficulty: number;
  prompt: string;
  hint: string | null;
  imageUrl: string | null;
  /** Up to four clue pictures for a "4 Pics 1 Word" question. */
  imageUrls: string[];
  options: QuestionOption[];
  answer: string;
  explanation: string;
  active: boolean;
  /** "seed" (curated bank) or "generated" (created by the daily generator). */
  source: string;
  /** "approved" (dealable) or "pending" (awaiting review). */
  status: string;
  /** The content day a generated question belongs to; null = evergreen. */
  dayKey: string | null;
};

const OPTION_IDS = ["a", "b", "c", "d", "e", "f"] as const;
const DIFFICULTY_LABELS = ["", "Warm-up", "Easy", "Medium", "Hard", "Brain-buster"];

const fieldClass =
  "focus-ring w-full rounded-2xl bg-[rgb(var(--surface-2))] px-3 py-3 text-base ring-1 ring-black/10 dark:ring-white/15";

type OptionDraft = { id: string; label: string; glyph: string };

type FormState = {
  editingId: string | null;
  levelSlug: LevelSlug;
  type: QuestionType;
  difficulty: string;
  prompt: string;
  hint: string;
  imageUrl: string;
  imageUrls: string[];
  explanation: string;
  active: boolean;
  options: OptionDraft[];
  answer: string;
};

function defaultOptions(): OptionDraft[] {
  return OPTION_IDS.slice(0, 4).map((id) => ({ id, label: "", glyph: "" }));
}

function initialForm(levelSlug: LevelSlug): FormState {
  return {
    editingId: null,
    levelSlug,
    type: "picture_riddle",
    difficulty: "1",
    prompt: "",
    hint: "",
    imageUrl: "",
    imageUrls: ["", "", "", ""],
    explanation: "",
    active: true,
    options: defaultOptions(),
    answer: "a",
  };
}

export function AdminClient({
  levels,
  initialQuestions,
}: {
  levels: AdminLevel[];
  initialQuestions: AdminQuestion[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [form, setForm] = useState<FormState>(() =>
    initialForm((levels[0]?.slug ?? "jss1") as LevelSlug),
  );
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "generated">("all");
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const levelById = useMemo(() => new Map(levels.map((level) => [level.id, level])), [levels]);
  const pendingCount = useMemo(
    () => initialQuestions.filter((question) => question.status !== "approved").length,
    [initialQuestions],
  );
  const filtered = initialQuestions.filter((question) => {
    if (levelFilter !== "all" && question.levelSlug !== levelFilter) return false;
    if (statusFilter === "pending") return question.status !== "approved";
    if (statusFilter === "generated") return question.source === "generated";
    return true;
  });

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function resetForm() {
    setForm(initialForm((levels[0]?.slug ?? "jss1") as LevelSlug));
    if (fileRef.current) fileRef.current.value = "";
  }

  function setOption(id: string, patch: Partial<OptionDraft>) {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((option) =>
        option.id === id ? { ...option, ...patch } : option,
      ),
    }));
  }

  function addOption() {
    setForm((prev) => {
      if (prev.options.length >= OPTION_IDS.length) return prev;
      const nextId = OPTION_IDS.find((id) => !prev.options.some((option) => option.id === id));
      if (!nextId) return prev;
      return { ...prev, options: [...prev.options, { id: nextId, label: "", glyph: "" }] };
    });
  }

  function removeOption(id: string) {
    setForm((prev) => {
      if (prev.options.length <= 2) return prev;
      const options = prev.options.filter((option) => option.id !== id);
      const answer = options.some((option) => option.id === prev.answer) ? prev.answer : options[0].id;
      return { ...prev, options, answer };
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const isFourPics = form.type === "four_pics";
      const input = {
        levelSlug: form.levelSlug,
        type: form.type,
        difficulty: Number(form.difficulty),
        prompt: form.prompt.trim(),
        hint: form.hint.trim() || undefined,
        imageUrl: isFourPics ? null : form.imageUrl.trim() || null,
        imageUrls: isFourPics ? form.imageUrls.map((url) => url.trim()).filter(Boolean) : [],
        options: isFourPics
          ? []
          : form.options.map((option) => ({
              id: option.id,
              label: option.label.trim(),
              glyph: option.glyph.trim() || undefined,
            })),
        answer: isFourPics ? form.answer.trim().toUpperCase() : form.answer,
        explanation: form.explanation.trim(),
        active: form.active,
        ...(form.editingId ? { id: form.editingId } : {}),
      };
      const res = await saveQuestion(input);
      if (res.ok) {
        setMessage({
          kind: "ok",
          text: form.editingId ? "Question updated." : "Question created.",
        });
        resetForm();
        router.refresh();
      } else {
        setMessage({ kind: "err", text: res.error });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMessage({ kind: "err", text: "Choose an image file first." });
      return;
    }
    setMessage(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.set("file", file);
      const res = await uploadQuestionImage(formData);
      if (res.ok) {
        update("imageUrl", res.data.url);
        setMessage({ kind: "ok", text: "Image uploaded." });
      } else {
        setMessage({ kind: "err", text: res.error });
      }
    } finally {
      setUploading(false);
    }
  }

  function handleEdit(question: AdminQuestion) {
    setMessage(null);
    setForm({
      editingId: question.id,
      levelSlug: question.levelSlug as LevelSlug,
      type: question.type,
      difficulty: String(question.difficulty),
      prompt: question.prompt,
      hint: question.hint ?? "",
      imageUrl: question.imageUrl ?? "",
      imageUrls: [0, 1, 2, 3].map((i) => question.imageUrls[i] ?? ""),
      explanation: question.explanation,
      active: question.active,
      options: question.options.map((option) => ({
        id: option.id,
        label: option.label,
        glyph: option.glyph ?? "",
      })),
      answer: question.answer,
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleToggle(question: AdminQuestion, active: boolean) {
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const res = await toggleQuestionActive(question.id, active);
      if (res.ok) router.refresh();
      else setMessage({ kind: "err", text: res.error });
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(question: AdminQuestion) {
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const res = await approveQuestion(question.id);
      if (res.ok) router.refresh();
      else setMessage({ kind: "err", text: res.error });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(question: AdminQuestion) {
    if (busy) return;
    if (!confirm("Delete this question? This cannot be undone.")) return;
    setMessage(null);
    setBusy(true);
    try {
      const res = await deleteQuestion(question.id);
      if (res.ok) {
        if (form.editingId === question.id) resetForm();
        router.refresh();
      } else {
        setMessage({ kind: "err", text: res.error });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {message ? (
        <div
          role="status"
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-bold ring-1",
            message.kind === "ok"
              ? "bg-mint/15 text-emerald-700 ring-mint/40 dark:text-mint"
              : "bg-coral/15 text-coral ring-coral/40",
          )}
        >
          {message.text}
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {/*  Add / edit question                                              */}
      {/* ---------------------------------------------------------------- */}
      <section ref={formRef} className="card p-4 sm:p-5">
        <h2 className="text-lg font-extrabold">
          {form.editingId ? "Edit question" : "Add a question"}
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="level" className="mb-1 block text-sm font-bold">
                Level
              </label>
              <select
                id="level"
                className={fieldClass}
                value={form.levelSlug}
                onChange={(event) => update("levelSlug", event.target.value as LevelSlug)}
              >
                {levels.map((level) => (
                  <option key={level.id} value={level.slug}>
                    {level.badgeEmoji} {level.slug.toUpperCase()} · {level.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="type" className="mb-1 block text-sm font-bold">
                Type
              </label>
              <select
                id="type"
                className={fieldClass}
                value={form.type}
                onChange={(event) => update("type", event.target.value as QuestionType)}
              >
                {QUESTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {QUESTION_TYPE_LABELS[type].emoji} {QUESTION_TYPE_LABELS[type].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="difficulty" className="mb-1 block text-sm font-bold">
                Difficulty
              </label>
              <select
                id="difficulty"
                className={fieldClass}
                value={form.difficulty}
                onChange={(event) => update("difficulty", event.target.value)}
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={String(value)}>
                    {value} · {DIFFICULTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prompt" className="mb-1 block text-sm font-bold">
              Prompt
            </label>
            <textarea
              id="prompt"
              className={cn(fieldClass, "min-h-[88px] resize-y")}
              value={form.prompt}
              onChange={(event) => update("prompt", event.target.value)}
              placeholder="What do the students need to solve?"
              required
            />
          </div>

          <div>
            <label htmlFor="hint" className="mb-1 block text-sm font-bold">
              Hint <span className="muted font-normal">(optional)</span>
            </label>
            <input
              id="hint"
              className={fieldClass}
              value={form.hint}
              onChange={(event) => update("hint", event.target.value)}
              placeholder="A nudge shown when the student spends a 💡 Hint"
            />
          </div>

          {form.type === "four_pics" ? (
            <fieldset className="card-soft p-3">
              <legend className="mb-1 text-sm font-bold">
                Four clue pictures <span className="muted font-normal">(at least one)</span>
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {form.imageUrls.map((url, index) => (
                  <div key={index} className="flex flex-col gap-1">
                    <label
                      htmlFor={`image-${index}`}
                      className="muted text-xs font-bold uppercase"
                    >
                      Picture {index + 1}
                    </label>
                    <input
                      id={`image-${index}`}
                      className={fieldClass}
                      value={url}
                      onChange={(event) =>
                        update(
                          "imageUrls",
                          form.imageUrls.map((value, i) =>
                            i === index ? event.target.value : value,
                          ),
                        )
                      }
                      placeholder="https://…"
                      aria-label={`Picture ${index + 1} URL`}
                    />
                    {url.trim() ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={`Picture ${index + 1} preview`}
                        className="h-20 w-full rounded-xl object-cover"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <label htmlFor="word-answer" className="mb-1 block text-sm font-bold">
                  Word answer{" "}
                  <span className="muted font-normal">(A–Z only, students spell it)</span>
                </label>
                <input
                  id="word-answer"
                  className={cn(fieldClass, "uppercase tracking-widest")}
                  value={form.answer}
                  onChange={(event) =>
                    update("answer", event.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                  }
                  placeholder="FISH"
                  minLength={3}
                  maxLength={16}
                  required
                  aria-label="Word answer"
                />
              </div>
            </fieldset>
          ) : (
            <fieldset>
              <legend className="mb-1 text-sm font-bold">
                Options <span className="muted font-normal">(pick the correct one)</span>
              </legend>
              <div className="flex flex-col gap-2">
                {form.options.map((option) => (
                  <div key={option.id} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="answer"
                      className="focus-ring h-5 w-5 shrink-0"
                      checked={form.answer === option.id}
                      onChange={() => update("answer", option.id)}
                      aria-label={`Mark option ${option.id.toUpperCase()} as correct`}
                    />
                    <span className="muted w-4 shrink-0 text-center text-sm font-bold uppercase">
                      {option.id}
                    </span>
                    <input
                      className={cn(fieldClass, "flex-1")}
                      value={option.label}
                      onChange={(event) => setOption(option.id, { label: event.target.value })}
                      placeholder={`Option ${option.id.toUpperCase()}`}
                      aria-label={`Option ${option.id.toUpperCase()} label`}
                    />
                    <input
                      className={cn(fieldClass, "w-16 shrink-0 text-center")}
                      value={option.glyph}
                      onChange={(event) => setOption(option.id, { glyph: event.target.value })}
                      placeholder="🙂"
                      maxLength={8}
                      aria-label={`Option ${option.id.toUpperCase()} glyph`}
                    />
                    <button
                      type="button"
                      onClick={() => removeOption(option.id)}
                      disabled={form.options.length <= 2}
                      className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-coral/15 font-bold text-coral disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`Remove option ${option.id.toUpperCase()}`}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              {form.options.length < OPTION_IDS.length ? (
                <button type="button" onClick={addOption} className="btn-ghost focus-ring mt-2 w-full">
                  ➕ Add option
                </button>
              ) : null}
            </fieldset>
          )}

          <div>
            <label htmlFor="explanation" className="mb-1 block text-sm font-bold">
              Explanation
            </label>
            <textarea
              id="explanation"
              className={cn(fieldClass, "min-h-[72px] resize-y")}
              value={form.explanation}
              onChange={(event) => update("explanation", event.target.value)}
              placeholder="Why is that the answer?"
              required
            />
          </div>

          {/* Image (single-image question types only) */}
          {form.type !== "four_pics" ? (
            <div className="card-soft p-3">
              <p className="mb-2 text-sm font-bold">Image (optional)</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  aria-label="Question image file"
                  className={cn(fieldClass, "flex-1 file:mr-3 file:rounded-xl file:border-0 file:bg-brand-400/20 file:px-3 file:py-2 file:font-bold file:text-brand-600")}
                />
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={uploading}
                  className="btn-ghost focus-ring"
                >
                  {uploading ? "Uploading…" : "Upload image"}
                </button>
              </div>
              <input
                className={cn(fieldClass, "mt-2")}
                value={form.imageUrl}
                onChange={(event) => update("imageUrl", event.target.value)}
                placeholder="https://… (uploaded URL, editable)"
                aria-label="Image URL"
              />
              {form.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.imageUrl}
                  alt="Question preview"
                  className="mt-2 h-24 w-24 rounded-xl object-cover"
                />
              ) : null}
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              className="focus-ring h-5 w-5"
              checked={form.active}
              onChange={(event) => update("active", event.target.checked)}
            />
            Active (shown to students)
          </label>

          {/* Live preview */}
          <div className="card-soft p-4">
            <p className="muted text-xs font-bold uppercase tracking-wide">Live preview</p>
            <p className="mt-2 text-lg font-bold">
              {form.prompt.trim() || "Your question prompt…"}
            </p>
            {form.type === "four_pics" ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {form.imageUrls.map((url, index) =>
                    url.trim() ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={index}
                        src={url}
                        alt=""
                        className="h-24 w-full rounded-xl object-cover"
                      />
                    ) : (
                      <div
                        key={index}
                        className="flex h-24 items-center justify-center rounded-xl bg-[rgb(var(--surface))] text-sm ring-1 ring-dashed ring-black/15 dark:ring-white/20"
                      >
                        <span className="muted">Picture {index + 1}</span>
                      </div>
                    ),
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {form.answer
                    ? form.answer.split("").map((letter, index) => (
                        <span
                          key={index}
                          className="flex h-9 w-8 items-center justify-center rounded-lg bg-mint/20 text-sm font-extrabold ring-1 ring-mint"
                        >
                          {letter}
                        </span>
                      ))
                    : <span className="muted text-sm">The word students must spell…</span>}
                </div>
              </>
            ) : (
              <>
                {form.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.imageUrl}
                    alt=""
                    className="mt-2 h-24 w-24 rounded-xl object-cover"
                  />
                ) : null}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {form.options.map((option) => {
                    const correct = option.id === form.answer;
                    return (
                      <div
                        key={option.id}
                        className={cn(
                          "rounded-2xl px-3 py-3 text-sm font-bold ring-1",
                          correct
                            ? "bg-mint/20 ring-mint"
                            : "bg-[rgb(var(--surface))] ring-black/10 dark:ring-white/15",
                        )}
                      >
                        {option.glyph.trim() ? (
                          <span className="mr-1 text-lg" aria-hidden>
                            {option.glyph}
                          </span>
                        ) : null}
                        {option.label.trim() || option.id.toUpperCase()}
                        {correct ? <span className="muted ml-2 text-xs">✓ correct</span> : null}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary focus-ring flex-1">
              {busy ? "Saving…" : form.editingId ? "Save changes" : "Add question"}
            </button>
            {form.editingId ? (
              <button
                type="button"
                onClick={resetForm}
                disabled={busy}
                className="btn-ghost focus-ring"
              >
                Cancel edit
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/*  Questions list                                                   */}
      {/* ---------------------------------------------------------------- */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Recent questions</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-bold">
              <span className="muted">Show</span>
              <select
                className={cn(fieldClass, "w-auto")}
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as "all" | "pending" | "generated")
                }
              >
                <option value="all">All</option>
                <option value="generated">Generated daily</option>
                <option value="pending">Needs review{pendingCount > 0 ? ` (${pendingCount})` : ""}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm font-bold">
              <span className="muted">Level</span>
              <select
                className={cn(fieldClass, "w-auto")}
                value={levelFilter}
                onChange={(event) => setLevelFilter(event.target.value)}
              >
                <option value="all">All</option>
                {levels.map((level) => (
                  <option key={level.id} value={level.slug}>
                    {level.badgeEmoji} {level.slug.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="muted mt-4 text-sm">No questions match this filter yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {filtered.map((question) => {
              const level = levelById.get(question.levelId);
              const meta = QUESTION_TYPE_LABELS[question.type];
              return (
                <li key={question.id} className="card-soft flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip bg-grape/15 text-grape">
                      {level?.badgeEmoji ?? "❓"} {level?.slug ?? question.levelSlug}
                    </span>
                    <span className="chip bg-brand-400/15 text-brand-600">
                      {meta.emoji} {meta.label}
                    </span>
                    <span className="chip bg-sunny/20 text-amber-800 dark:text-amber-200">
                      Lv {question.difficulty}
                    </span>
                    {question.source === "generated" ? (
                      <span className="chip bg-mint/15 text-emerald-700 dark:text-mint">
                        ✨ Daily{question.dayKey ? ` · ${question.dayKey}` : ""}
                      </span>
                    ) : null}
                    {question.status !== "approved" ? (
                      <span className="chip bg-sunny/25 text-amber-800 dark:text-amber-200">
                        ⏳ Needs review
                      </span>
                    ) : null}
                    {!question.active ? (
                      <span className="chip bg-coral/15 text-coral">Hidden</span>
                    ) : null}
                  </div>
                  <p className="line-clamp-2 text-sm font-bold">{question.prompt}</p>
                  {question.type === "four_pics" ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {question.imageUrls.map((url, index) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={index}
                          src={url}
                          alt=""
                          className="h-12 w-12 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/15"
                        />
                      ))}
                      <span className="chip ml-1 bg-mint/15 text-emerald-700 dark:text-mint">
                        🔤 {question.answer.length} letters
                      </span>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-sm font-bold">
                      <input
                        type="checkbox"
                        className="focus-ring h-5 w-5"
                        checked={question.active}
                        disabled={busy}
                        onChange={(event) => handleToggle(question, event.target.checked)}
                      />
                      Active
                    </label>
                    {question.status !== "approved" ? (
                      <button
                        type="button"
                        onClick={() => handleApprove(question)}
                        disabled={busy}
                        className="btn-primary focus-ring !min-h-[44px] !px-4 !py-2 !text-sm"
                      >
                        ✅ Approve
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleEdit(question)}
                      disabled={busy}
                      className="btn-ghost focus-ring !min-h-[44px] !px-4 !py-2 !text-sm"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(question)}
                      disabled={busy}
                      className="btn-ghost focus-ring !min-h-[44px] !px-4 !py-2 !text-sm !text-coral"
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
