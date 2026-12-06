import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { cn } from "../lib/utils";

// Ornamen murni dekoratif: semuanya aria-hidden dan mengikuti warna teks
// (currentColor), jadi warnanya diatur lewat className, misalnya "text-sand".
// Animasi CSS otomatis dimatikan oleh aturan prefers-reduced-motion di index.css.

export function Sparkle({
  className,
  twinkle = true,
  delay = 0,
}: {
  className?: string;
  twinkle?: boolean;
  delay?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-4 w-4 shrink-0", twinkle && "animate-twinkle", className)}
      style={twinkle ? { animationDelay: `${delay}s` } : undefined}
    >
      <path d="M12 0C12.7 7.1 16.9 11.3 24 12C16.9 12.7 12.7 16.9 12 24C11.3 16.9 7.1 12.7 0 12C7.1 11.3 11.3 7.1 12 0Z" />
    </svg>
  );
}

const WAVE_PATH = (() => {
  let d = "M0 6";
  for (let x = 0; x < 480; x += 24) d += ` q6 -5 12 0 t12 0`;
  return d;
})();

export function WaveDivider({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 12"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className={cn("h-3 w-full text-sand", className)}
    >
      <path
        d={WAVE_PATH}
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const STAMP_TONES = {
  white: "#FFFFFF",
  cream: "#FAF6F1",
  mist: "#E6F0FA",
} as const;

// Bingkai perangko: tepi bergerigi dibuat dari pola lingkaran transparan
// (radial-gradient); isi di dalamnya menutupi lubang selain yang di tepi.
export function StampFrame({
  children,
  className,
  innerClassName,
  tone = "white",
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  tone?: keyof typeof STAMP_TONES;
}) {
  const color = STAMP_TONES[tone];
  const edge: CSSProperties = {
    padding: 7,
    background: `radial-gradient(circle, transparent 0 4px, ${color} 4.5px) -6px -6px / 12px 12px`,
    filter: "drop-shadow(0 8px 18px rgba(29,42,87,0.12))",
  };
  return (
    <div className={cn("relative", className)} style={edge}>
      <div
        className={cn("h-full rounded-[2px] border border-dashed border-sand p-4", innerClassName)}
        style={{ backgroundColor: color }}
      >
        {children}
      </div>
    </div>
  );
}

// Badge bulat dengan teks melingkar; isi tengah (misalnya Sparkle) lewat children.
export function CircleBadge({
  text,
  children,
  size = 96,
  className,
  spin = true,
}: {
  text: string;
  children?: ReactNode;
  size?: number;
  className?: string;
  spin?: boolean;
}) {
  const pathId = useId();
  return (
    <div
      aria-hidden="true"
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className={cn("absolute inset-0 h-full w-full", spin && "animate-spin-slow")}>
        <defs>
          <path id={pathId} d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0" />
        </defs>
        <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.45" />
        <text
          fill="currentColor"
          style={{ fontSize: 9.5, letterSpacing: "0.28em", fontWeight: 600, textTransform: "uppercase" }}
        >
          {/* textLength = keliling lingkaran (2π × 38) agar teks pas satu putaran */}
          <textPath href={`#${pathId}`} textLength={238} lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

// Garis lengkung tipis; tergambar pelan sekali saat pertama kali terlihat di layar.
export function Swoosh({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <svg viewBox="0 0 320 60" fill="none" aria-hidden="true" className={cn("text-sky", className)}>
      <motion.path
        d="M4 46C62 10 128 4 184 22C226 36 262 44 316 14"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
        whileInView={{ pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      />
    </svg>
  );
}

// Angka yang menghitung naik dari 0 saat terlihat di layar. Selama animasi tampil
// dengan jumlah desimal yang sama; setelah selesai menampilkan teks `value` apa
// adanya, jadi nilai akhirnya selalu persis sama dengan aslinya. Pembaca layar
// langsung mendapat nilai asli.
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const target = Number.parseFloat(value);
  const decimals = value.includes(".") ? value.split(".")[1].length : 0;
  const [display, setDisplay] = useState(() => (0).toFixed(decimals));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!inView || done) return;
    if (reduceMotion || Number.isNaN(target)) {
      setDone(true);
      return;
    }
    const controls = animate(0, target, {
      duration: 1.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v.toFixed(decimals)),
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [inView, done, reduceMotion, target, decimals]);

  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{done ? value : display}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}

// Varian CountUp untuk bilangan bulat yang ditampilkan lewat formatter (mis. pemisah
// ribuan). Setelah selesai selalu menampilkan format(value) persis; jika value berubah
// sesudahnya, nilai baru langsung tampil tanpa animasi ulang.
export function CountUpNumber({
  value,
  format = (n) => String(n),
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!inView || done) return;
    if (reduceMotion || !Number.isFinite(value) || value === 0) {
      setDone(true);
      return;
    }
    const controls = animate(0, value, {
      duration: 1.2,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [inView, done, reduceMotion, value]);

  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{done ? format(value) : format(display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
