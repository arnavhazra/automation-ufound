export type TtsVoice = "caller" | "agent" | "tech";

function pickVoice(hint: TtsVoice): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;

  const english = voices.filter((voice) => /en[-_]/i.test(voice.lang));
  const pool = english.length ? english : voices;

  if (hint === "caller") {
    return (
      pool.find((voice) => /female|samantha|victoria|karen|moira/i.test(voice.name)) ??
      pool[0]
    );
  }
  if (hint === "tech") {
    return (
      pool.find((voice) => /male|daniel|alex|fred|david/i.test(voice.name)) ??
      pool[pool.length - 1]
    );
  }
  return (
    pool.find((voice) => /male|daniel|alex|google us english/i.test(voice.name)) ??
    pool[Math.min(1, pool.length - 1)]
  );
}

export function cancelSpeech(): void {
  if (typeof window === "undefined") return;
  window.speechSynthesis?.cancel();
}

export async function speak(
  text: string,
  hint: TtsVoice,
  signal?: AbortSignal,
): Promise<void> {
  if (typeof window === "undefined" || !window.speechSynthesis) return;

  if (window.speechSynthesis.getVoices().length === 0) {
    await new Promise<void>((resolve) => {
      const onVoices = () => {
        window.speechSynthesis.removeEventListener("voiceschanged", onVoices);
        resolve();
      };
      window.speechSynthesis.addEventListener("voiceschanged", onVoices);
      window.setTimeout(resolve, 250);
    });
  }

  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("aborted", "AbortError"));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(hint);
    if (voice) utterance.voice = voice;
    utterance.rate = hint === "tech" ? 1 : 1.06;
    utterance.pitch = hint === "caller" ? 1.12 : hint === "tech" ? 0.88 : 1;

    const onAbort = () => {
      window.speechSynthesis.cancel();
      reject(new DOMException("aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    utterance.onend = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    utterance.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };

    window.speechSynthesis.speak(utterance);
  });
}

export function playAudioBuffer(buffer: ArrayBuffer): Promise<void> {
  return new Promise((resolve) => {
    const blob = new Blob([buffer], { type: "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    void audio.play().catch(() => resolve());
  });
}
