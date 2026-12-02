"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export type SoundName = "correct" | "wrong" | "click" | "levelup" | "help" | "pop" | "whoosh" | "complete";

const SOUND_SRC: Record<SoundName, string> = {
  correct: "/sounds/correct.wav",
  wrong: "/sounds/wrong.wav",
  click: "/sounds/click.wav",
  levelup: "/sounds/levelup.wav",
  help: "/sounds/help.wav",
  pop: "/sounds/pop.wav",
  whoosh: "/sounds/whoosh.wav",
  complete: "/sounds/complete.wav",
};

const VOLUME: Record<SoundName, number> = {
  correct: 0.55,
  wrong: 0.4,
  click: 0.3,
  levelup: 0.6,
  help: 0.45,
  pop: 0.4,
  whoosh: 0.35,
  complete: 0.65,
};

type SoundApi = {
  play: (name: SoundName) => void;
  muted: boolean;
  toggleMuted: () => void;
  setMuted: (muted: boolean) => void;
};

const SoundContext = createContext<SoundApi>({
  play: () => undefined,
  muted: false,
  toggleMuted: () => undefined,
  setMuted: () => undefined,
});

const STORAGE_KEY = "bq:muted";

/**
 * Tiny Howler-backed sound manager.
 *
 * Howler is imported dynamically so it never runs during SSR, and every play()
 * is a no-op while muted or before the first user gesture (browsers block
 * autoplay). Sounds are plain <audio>/WebAudio WAV files under /public/sounds.
 */
export function SoundProvider({ children }: { children: React.ReactNode }) {
  const howls = useRef<Record<SoundName, unknown> | null>(null);
  const [muted, setMutedState] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    setMutedState(stored === "1");
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    let cancelled = false;
    (async () => {
      const { Howler } = await import("howler");
      if (!cancelled) Howler.mute(muted);
    })();
    return () => {
      cancelled = true;
    };
  }, [muted, ready]);

  const play = useCallback(
    (name: SoundName) => {
      if (muted) return;
      void (async () => {
        try {
          const { Howl } = await import("howler");
          if (!howls.current) {
            howls.current = {
              correct: new Howl({ src: [SOUND_SRC.correct], volume: VOLUME.correct, preload: true }),
              wrong: new Howl({ src: [SOUND_SRC.wrong], volume: VOLUME.wrong, preload: true }),
              click: new Howl({ src: [SOUND_SRC.click], volume: VOLUME.click, preload: true }),
              levelup: new Howl({ src: [SOUND_SRC.levelup], volume: VOLUME.levelup, preload: true }),
              help: new Howl({ src: [SOUND_SRC.help], volume: VOLUME.help, preload: true }),
              pop: new Howl({ src: [SOUND_SRC.pop], volume: VOLUME.pop, preload: true }),
              whoosh: new Howl({ src: [SOUND_SRC.whoosh], volume: VOLUME.whoosh, preload: true }),
              complete: new Howl({ src: [SOUND_SRC.complete], volume: VOLUME.complete, preload: true }),
            };
          }
          const sound = howls.current[name] as { play: () => number } | undefined;
          sound?.play();
        } catch {
          // Audio is a nice-to-have — never break the game for it.
        }
      })();
    },
    [muted],
  );

  const toggleMuted = useCallback(() => setMutedState((m) => !m), []);
  const setMuted = useCallback((m: boolean) => setMutedState(m), []);

  return (
    <SoundContext.Provider value={{ play, muted, toggleMuted, setMuted }}>{children}</SoundContext.Provider>
  );
}

export function useSound() {
  return useContext(SoundContext);
}
