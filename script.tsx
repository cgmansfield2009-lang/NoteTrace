import React, { useEffect, useRef, useState } from "react";

export default function NoteListener() {
  const [isListening, setIsListening] = useState(false);
  const [note, setNote] = useState("--");
  const [frequency, setFrequency] = useState("-- Hz");
  const [status, setStatus] = useState("Ready");
  const [history, setHistory] = useState<string[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);

  const startListening = async () => {
    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
        });

      streamRef.current = stream;

      const AudioContextConstructor =
        window.AudioContext ||
        (
          window as typeof window & {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;

      if (!AudioContextConstructor) {
        throw new Error(
          "Web Audio API is not supported."
        );
      }

      const audioContext =
        new AudioContextConstructor();

      audioContextRef.current = audioContext;

      const analyser =
        audioContext.createAnalyser();

      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;

      analyserRef.current = analyser;

      const microphone =
        audioContext.createMediaStreamSource(
          stream
        );

      microphone.connect(analyser);

      setIsListening(true);
      setStatus("Listening...");

      detectPitch();
    } catch (error) {
      console.error(error);

      setStatus(
        "Microphone permission denied."
      );
    }
  };

  const stopListening = () => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(
        animationRef.current
      );

      animationRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current
        .getTracks()
        .forEach((track) => track.stop());

      streamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    analyserRef.current = null;

    setIsListening(false);
    setStatus("Ready");
    setNote("--");
    setFrequency("-- Hz");

    drawEmptyWave();
  };

  const detectPitch = () => {
    const analyser = analyserRef.current;
    const audioContext =
      audioContextRef.current;

    if (!analyser || !audioContext) {
      return;
    }

    const buffer =
      new Float32Array(
        analyser.fftSize
      );

    analyser.getFloatTimeDomainData(
      buffer
    );

    drawWaveform(buffer);

    const detectedFrequency =
      autoCorrelate(
        buffer,
        audioContext.sampleRate
      );

    if (detectedFrequency > 0) {
      const detectedNote =
        frequencyToNote(
          detectedFrequency
        );

      setNote(detectedNote);

      setFrequency(
        `${detectedFrequency.toFixed(2)} Hz`
      );

      setHistory((previous) => {
        const last =
          previous[previous.length - 1];

        if (last === detectedNote) {
          return previous;
        }

        return [
          ...previous,
          detectedNote,
        ].slice(-12);
      });
    }

    animationRef.current =
      requestAnimationFrame(
        detectPitch
      );
  };

  const autoCorrelate = (
    buffer: Float32Array,
    sampleRate: number
  ): number => {
    const size = buffer.length;

    let rms = 0;

    for (let i = 0; i < size; i++) {
      rms +=
        buffer[i] * buffer[i];
    }

    rms = Math.sqrt(rms / size);

    if (rms < 0.01) {
      return -1;
    }

    let bestOffset = -1;
    let bestCorrelation = 0;

    const minOffset = Math.floor(
      sampleRate / 1000
    );

    const maxOffset = Math.min(
      Math.floor(sampleRate / 50),
      size / 2
    );

    for (
      let offset = minOffset;
      offset < maxOffset;
      offset++
    ) {
      let correlation = 0;

      for (
        let i = 0;
        i < size - offset;
        i++
      ) {
        correlation +=
          buffer[i] *
          buffer[i + offset];
      }

      correlation /=
        size - offset;

      if (
        correlation >
        bestCorrelation
      ) {
        bestCorrelation =
          correlation;

        bestOffset = offset;
      }
    }

    if (
      bestOffset === -1 ||
      bestCorrelation < 0.01
    ) {
      return -1;
    }

    return sampleRate / bestOffset;
  };

  const frequencyToNote = (
    frequencyValue: number
  ): string => {
    const noteNames = [
      "C",
      "C#",
      "D",
      "D#",
      "E",
      "F",
      "F#",
      "G",
      "G#",
      "A",
      "A#",
      "B",
    ];

    const midi =
      Math.round(
        69 +
          12 *
            Math.log2(
              frequencyValue / 440
            )
      );

    const noteName =
      noteNames[
        ((midi % 12) + 12) % 12
      ];

    const octave =
      Math.floor(midi / 12) - 1;

    return `${noteName}${octave}`;
  };

  const drawWaveform = (
    buffer: Float32Array
  ) => {
    const canvas =
      canvasRef.current;

    if (!canvas) {
      return;
    }

    const context =
      canvas.getContext("2d");

    if (!context) {
      return;
    }

    const ratio =
      window.devicePixelRatio || 1;

    const width =
      canvas.clientWidth;

    const height =
      canvas.clientHeight;

    canvas.width =
      width * ratio;

    canvas.height =
      height * ratio;

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.beginPath();

    context.lineWidth = 3;
    context.strokeStyle =
      "#8b7cff";

    const sliceWidth =
      canvas.width /
      buffer.length;

    let x = 0;

    for (
      let i = 0;
      i < buffer.length;
      i++
    ) {
      const y =
        (
          0.5 -
          buffer[i] * 2.5
        ) *
        canvas.height;

      if (i === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }

      x += sliceWidth;
    }

    context.stroke();
  };

  const drawEmptyWave = () => {
    const canvas =
      canvasRef.current;

    if (!canvas) {
      return;
    }

    const context =
      canvas.getContext("2d");

    if (!context) {
      return;
    }

    const ratio =
      window.devicePixelRatio || 1;

    const width =
      canvas.clientWidth;

    const height =
      canvas.clientHeight;

    canvas.width =
      width * ratio;

    canvas.height =
      height * ratio;

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.beginPath();

    context.strokeStyle =
      "#35334a";

    context.lineWidth = 2;

    context.moveTo(
      0,
      canvas.height / 2
    );

    context.lineTo(
      canvas.width,
      canvas.height / 2
    );

    context.stroke();
  };

  useEffect(() => {
    drawEmptyWave();

    return () => {
      if (
        animationRef.current !== null
      ) {
        cancelAnimationFrame(
          animationRef.current
        );
      }

      if (streamRef.current) {
        streamRef.current
          .getTracks()
          .forEach((track) =>
            track.stop()
          );
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        padding: "40px 20px",
        background:
          "radial-gradient(circle at top, #30265d 0%, #15132e 45%, #090914 100%)",
        color: "white",
        fontFamily:
          "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "700px",
          margin: "0 auto",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding:
              "10px 18px",
            borderRadius:
              "999px",
            background:
              "rgba(255,255,255,0.07)",
            border:
              "1px solid rgba(255,255,255,0.12)",
            color: "#c9c5db",
            fontSize: "13px",
            letterSpacing:
              "0.5px",
          }}
        >
          〽 REAL-TIME PITCH DETECTION
        </div>

        <h1
          style={{
            margin:
              "28px 0 15px",
            fontSize:
              "clamp(45px, 9vw, 70px)",
            letterSpacing:
              "-2px",
          }}
        >
          Note Listener
        </h1>

        <p
          style={{
            color: "#aaa6c2",
            fontSize: "18px",
            lineHeight: 1.5,
            marginBottom: "35px",
          }}
        >
          Listen to a sound and detect
          the notes and frequencies
          as they play.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(3, 1fr)",
            gap: "5px",
            padding: "5px",
            borderRadius:
              "999px",
            background:
              "rgba(255,255,255,0.06)",
            marginBottom: "35px",
          }}
        >
          <button
            style={{
              border: "none",
              borderRadius:
                "999px",
              padding: "14px",
              background: "white",
              color: "#171522",
              fontWeight: 600,
            }}
          >
            🎙 Record
          </button>

          <button
            style={{
              border: "none",
              borderRadius:
                "999px",
              padding: "14px",
              background:
                "transparent",
              color: "#c2bfd2",
              fontWeight: 600,
            }}
          >
            ↑ Upload
          </button>

          <button
            style={{
              border: "none",
              borderRadius:
                "999px",
              padding: "14px",
              background:
                "transparent",
              color: "#c2bfd2",
              fontWeight: 600,
            }}
          >
            ⌕ Search
          </button>
        </div>

        <div
          style={{
            padding:
              "30px 20px 45px",
            borderRadius:
              "30px",
            background:
              "rgba(255,255,255,0.04)",
            border:
              "1px solid rgba(255,255,255,0.1)",
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              width: "100%",
              height: "200px",
              display: "block",
              borderRadius:
                "20px",
              background:
                "#0c0c16",
            }}
          />

          <div
            style={{
              margin:
                "25px 0",
              color: "#817d98",
              fontSize: "17px",
            }}
          >
            {status}
          </div>

          <button
            onClick={
              isListening
                ? stopListening
                : startListening
            }
            style={{
              width: "140px",
              height: "140px",
              borderRadius:
                "50%",
              border: "none",
              background:
                "linear-gradient(145deg, #ff4058, #ed1838)",
              color: "white",
              fontSize: "45px",
              cursor: "pointer",
              boxShadow:
                "0 15px 45px rgba(255,35,65,0.35)",
            }}
          >
            🎙
          </button>

          <div
            style={{
              marginTop: "18px",
              color: "#c9c5d5",
              fontSize: "17px",
            }}
          >
            {isListening
              ? "Tap to stop"
              : "Tap to listen"}
          </div>
        </div>

        <div
          style={{
            marginTop: "25px",
            padding: "40px",
            borderRadius:
              "28px",
            background:
              "rgba(115,90,255,0.12)",
            border:
              "1px solid rgba(255,255,255,0.1)",
          }}
        >
          <div
            style={{
              color: "#817d98",
              fontSize: "12px",
              letterSpacing:
                "2px",
              fontWeight:
                "bold",
            }}
          >
            CURRENT NOTE
          </div>

          <div
            style={{
              fontSize: "90px",
              fontWeight: "800",
              margin:
                "12px 0",
            }}
          >
            {note}
          </div>

          <div
            style={{
              fontSize: "25px",
              color: "#aaa6c2",
            }}
          >
            {frequency}
          </div>
        </div>

        <div
          style={{
            marginTop: "25px",
            padding: "28px",
            borderRadius:
              "25px",
            background:
              "rgba(255,255,255,0.04)",
            border:
              "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div
            style={{
              color: "#817d98",
              fontSize: "12px",
              letterSpacing:
                "2px",
              fontWeight:
                "bold",
            }}
          >
            RECENT NOTES
          </div>

          <div
            style={{
              marginTop: "15px",
              color: "#c6baff",
              fontSize: "18px",
              fontWeight:
                "bold",
              overflowX:
                "auto",
              whiteSpace:
                "nowrap",
            }}
          >
            {history.length > 0
              ? history.join(" → ")
              : "--"}
          </div>
        </div>
      </div>
    </div>
  );
}