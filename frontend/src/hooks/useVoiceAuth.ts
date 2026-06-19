import { useState, useCallback } from "react";

export function useVoiceAuth() {
  const [listening, setListening] = useState(false);
  const [attempts, setAttempts]   = useState(0);
  const MAX_ATTEMPTS              = 3;

  const listenForPassphrase = useCallback((
    expectedPassphrase: string,
    onResult: (success: boolean, heard: string) => void,
    onAskAgain: (attempt: number) => void
  ) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onResult(false, "Speech recognition not supported.");
      return;
    }

    let currentAttempt = 0;

    const tryListen = () => {
      if (currentAttempt >= MAX_ATTEMPTS) {
        setListening(false);
        onResult(false, "Too many failed attempts.");
        return;
      }

      const recognition          = new SpeechRecognition();
      recognition.lang           = "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;

      setListening(true);

      recognition.onresult = (event: any) => {
        const results: string[] = [];
        for (let i = 0; i < event.results[0].length; i++) {
          results.push(event.results[0][i].transcript.toLowerCase().trim());
        }

        const heard    = results[0];
        const expected = expectedPassphrase.toLowerCase().trim();

        // Check all alternatives for a match
        const matched = results.some(r =>
          r.includes(expected) ||
          expected.includes(r) ||
          similarity(r, expected) > 0.6
        );

        if (matched) {
          setListening(false);
          onResult(true, heard);
        } else {
          currentAttempt++;
          setAttempts(currentAttempt);
          if (currentAttempt < MAX_ATTEMPTS) {
            onAskAgain(currentAttempt);
            setTimeout(tryListen, 1500);
          } else {
            setListening(false);
            onResult(false, `Could not understand after ${MAX_ATTEMPTS} attempts.`);
          }
        }
      };

      recognition.onerror = () => {
        currentAttempt++;
        setAttempts(currentAttempt);
        if (currentAttempt < MAX_ATTEMPTS) {
          onAskAgain(currentAttempt);
          setTimeout(tryListen, 1500);
        } else {
          setListening(false);
          onResult(false, "Microphone error. Please try again.");
        }
      };

      recognition.start();
    };

    tryListen();
  }, []);

  // Similarity check between two strings
  const similarity = (a: string, b: string): number => {
    const longer  = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;
    if (longer.length === 0) return 1.0;
    let matches = 0;
    for (const char of shorter) {
      if (longer.includes(char)) matches++;
    }
    return matches / longer.length;
  };

  return { listening, attempts, listenForPassphrase };
}