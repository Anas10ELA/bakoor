import { useEffect, useRef, useState } from "react";
import { Pressable } from "react-native";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { t } from "@/lib/i18n";
import { cleanSharedText } from "@/lib/incomingTask";
import { Mic } from "./icons";
import { colors, radius } from "./theme";
import { lang, styleSheet } from "./lang";

// «قل مهمتك بصوتك» (letter W): the phone's own speech service turns what
// the person says into the task's name. The microphone is asked for on the
// first tap only (or when «مهمة بالصوت» on the app icon opened the form),
// nothing is recorded or kept, and the words only fill the field: the
// person still reads them and taps «أضف». Hidden on phones without a
// speech service.
function speechAvailable() {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

const ERROR_COPY = { "not-allowed": "voiceDenied", "service-not-allowed": "voiceFailed", "no-speech": "voiceNoSpeech", "speech-timeout": "voiceNoSpeech" };

export default function VoiceButton({ value = "", onText, onError, onListening, autoStart = false, style }) {
  const [shown] = useState(speechAvailable);
  const [listening, setListening] = useState(false);
  // The speech events are app-wide: they belong to this button only while it listens.
  const mine = useRef(false);
  // What was already typed: the spoken words follow it.
  const before = useRef("");

  const listen = (on) => {
    mine.current = on;
    setListening(on);
    onListening?.(on);
  };

  const start = async () => {
    onError?.("");
    before.current = String(value || "").trim();
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      onError?.(t(lang(), "voiceDenied"));
      return;
    }
    listen(true);
    try {
      ExpoSpeechRecognitionModule.start({ lang: lang() === "en" ? "en-US" : "ar-SA", interimResults: true, continuous: false, maxAlternatives: 1 });
    } catch {
      listen(false);
      onError?.(t(lang(), "voiceFailed"));
    }
  };
  const stop = () => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      listen(false);
    }
  };

  useSpeechRecognitionEvent("result", (event) => {
    if (!mine.current) return;
    const said = event.results?.[0]?.transcript || "";
    if (said) onText(cleanSharedText(before.current ? `${before.current} ${said}` : said));
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (!mine.current) return;
    listen(false);
    if (event.error !== "aborted") onError?.(t(lang(), ERROR_COPY[event.error] || "voiceFailed"));
  });
  useSpeechRecognitionEvent("end", () => {
    if (mine.current) listen(false);
  });

  useEffect(() => {
    if (autoStart && shown) start();
    return () => {
      if (!mine.current) return;
      mine.current = false;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Already stopped.
      }
    };
  }, []);

  if (!shown) return null;
  return (
    <Pressable
      onPress={listening ? stop : start}
      accessibilityRole="button"
      accessibilityLabel={t(lang(), listening ? "voiceStop" : "voiceStart")}
      accessibilityState={{ busy: listening }}
      hitSlop={2}
      style={[styles.button, listening && styles.on, style]}
    >
      <Mic size={20} color={listening ? colors.surface : colors.indigo} />
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  button: { width: 44, height: 44, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  on: { backgroundColor: colors.indigo },
}));
