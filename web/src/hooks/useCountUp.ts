import { useEffect, useRef, useState } from "react";

/**
 * Anima un número de 0 hasta `target` la primera vez que el elemento entra en
 * pantalla (contador de miembros de la portada). Con "reducir movimiento"
 * activado, sin IntersectionObserver o mientras `target` no llegó, muestra el
 * valor final directo: el número real nunca depende de que la animación corra.
 * `done` pasa a true cuando la cuenta llegó al número real (para el destello).
 */
export function useCountUp<T extends Element>(target: number | null | undefined, durationMs = 2200) {
  const ref = useRef<T | null>(null);
  const [value, setValue] = useState<number | null>(target ?? null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDone(false);
    if (target == null) {
      setValue(null);
      return;
    }
    const el = ref.current;
    const reduce =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !el || typeof IntersectionObserver === "undefined") {
      setValue(target);
      setDone(true);
      return;
    }

    let frame = 0;
    setValue(0);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / durationMs);
          // Exponential ease-out: arranca rápido y frena suave al llegar.
          const eased = p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
          setValue(Math.round(target * eased));
          if (p < 1) frame = requestAnimationFrame(tick);
          else setDone(true);
        };
        frame = requestAnimationFrame(tick);
      },
      // Arranca apenas asoma: así nunca se queda mostrando un "0" a la vista.
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target, durationMs]);

  return { ref, value, done };
}
