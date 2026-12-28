'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const SPLASH_SESSION_KEY = 'eather-splash-played';

export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY) === '1') {
        setVisible(false);
        return;
      }
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage access issues
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMotion(prefersReduced);

    // 3.0s logo animation before clean dissolve out
    const duration = prefersReduced ? 650 : 3000;
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, duration);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="eather-launch-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden select-none"
          style={{ backgroundColor: '#0B0F17' }}
          role="dialog"
          aria-label="EATHER AI launching"
        >
          {/* Subtle centered radial glow */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={
              reducedMotion
                ? { opacity: 0.55, scale: 1 }
                : { opacity: [0, 0.65, 0.55, 0.42], scale: [0.85, 1.05, 1.12, 1.0] }
            }
            transition={{
              duration: reducedMotion ? 0.3 : 3.0,
              times: reducedMotion ? undefined : [0, 0.14, 0.6, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="pointer-events-none absolute h-[420px] w-[420px] rounded-full blur-[96px]"
            style={{
              background:
                'radial-gradient(circle, rgba(59,130,246,0.38) 0%, rgba(139,92,246,0.28) 46%, rgba(11,15,23,0) 78%)',
            }}
          />

          <div className="relative flex flex-col items-center justify-center">
            <div className="relative h-40 w-72 flex items-center justify-center">
              {/* Thin luminous expanding ring pulse (1.44s - 2.28s) */}
              {!reducedMotion && (
                <motion.svg
                  aria-hidden="true"
                  width={120}
                  height={120}
                  viewBox="0 0 120 120"
                  fill="none"
                  initial={{ scale: 0.72, opacity: 0 }}
                  animate={{ scale: [0.72, 1.0, 2.5], opacity: [0, 0.9, 0] }}
                  transition={{
                    duration: 0.84,
                    delay: 1.44,
                    times: [0, 0.14, 1],
                    ease: [0.12, 0.8, 0.2, 1],
                  }}
                  className="pointer-events-none absolute"
                >
                  <defs>
                    <linearGradient id="splash-ring-grad" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#8B5CF6" />
                      <stop offset="50%" stopColor="#3B82F6" />
                      <stop offset="100%" stopColor="#22D3EE" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="60" r="46" stroke="url(#splash-ring-grad)" strokeWidth="1.5" />
                </motion.svg>
              )}

              {/* Left soft rounded frosted chat node gliding inward (0.00s - 1.25s) */}
              {!reducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ x: -175, y: 14, rotate: -10, opacity: 0, filter: 'blur(6px)', scale: 0.92 }}
                  animate={{
                    x: [-175, -18, 0],
                    y: [14, 2, 0],
                    rotate: [-10, -2, 0],
                    opacity: [0, 1, 1, 0],
                    filter: ['blur(6px)', 'blur(0px)', 'blur(0px)', 'blur(0px)'],
                    scale: [0.92, 1, 0.72],
                  }}
                  transition={{
                    duration: 1.32,
                    times: [0, 0.72, 0.92, 1],
                    ease: [0.32, 0, 0.15, 1],
                  }}
                  className="absolute h-12 w-16 rounded-2xl rounded-bl-sm border border-purple-300/45 shadow-[0_0_28px_rgba(139,92,246,0.45)]"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(168,85,247,0.48) 0%, rgba(59,130,246,0.22) 100%)',
                    backdropFilter: 'blur(12px)',
                  }}
                >
                  <div className="flex h-full items-center justify-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
                    <span className="h-1.5 w-1.5 rounded-full bg-purple-200/70" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
                  </div>
                </motion.div>
              )}

              {/* Right soft rounded frosted chat node gliding inward (0.00s - 1.25s) */}
              {!reducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ x: 175, y: -14, rotate: 10, opacity: 0, filter: 'blur(6px)', scale: 0.92 }}
                  animate={{
                    x: [175, 18, 0],
                    y: [-14, -2, 0],
                    rotate: [10, 2, 0],
                    opacity: [0, 1, 1, 0],
                    filter: ['blur(6px)', 'blur(0px)', 'blur(0px)', 'blur(0px)'],
                    scale: [0.92, 1, 0.72],
                  }}
                  transition={{
                    duration: 1.32,
                    times: [0, 0.72, 0.92, 1],
                    ease: [0.32, 0, 0.15, 1],
                  }}
                  className="absolute h-12 w-16 rounded-2xl rounded-br-sm border border-cyan-300/45 shadow-[0_0_28px_rgba(34,211,238,0.42)]"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(59,130,246,0.28) 0%, rgba(34,211,238,0.45) 100%)',
                    backdropFilter: 'blur(12px)',
                  }}
                >
                  <div className="flex h-full flex-col justify-center gap-1 px-3">
                    <span className="h-1 w-full rounded-full bg-cyan-100/80" />
                    <span className="h-1 w-3/4 rounded-full bg-white/65" />
                  </div>
                </motion.div>
              )}

              {/* Merged orbital brand mark with elastic pop (1.18s -> 3.00s) */}
              <motion.div
                initial={reducedMotion ? { opacity: 0, scale: 0.96 } : { opacity: 0, scale: 0.72, y: 0 }}
                animate={
                  reducedMotion
                    ? { opacity: 1, scale: 1, y: -12 }
                    : {
                        opacity: [0, 1, 1, 1],
                        scale: [0.72, 1.08, 0.98, 1.0],
                        y: [0, 0, 0, -24],
                      }
                }
                transition={
                  reducedMotion
                    ? { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
                    : {
                        opacity: { duration: 0.18, delay: 1.18, ease: 'easeOut' },
                        scale: { duration: 0.44, delay: 1.18, times: [0, 0.48, 0.78, 1], ease: [0.16, 1, 0.3, 1] },
                        y: { duration: 0.55, delay: 2.25, ease: [0.22, 1, 0.36, 1] },
                      }
                }
                className="relative flex items-center justify-center"
              >
                <svg
                  width={84}
                  height={84}
                  viewBox="0 0 64 64"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="drop-shadow-[0_0_26px_rgba(99,102,241,0.6)]"
                >
                  <defs>
                    <linearGradient id="splash-eather-grad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#A855F7" />
                      <stop offset="52%" stopColor="#3B82F6" />
                      <stop offset="100%" stopColor="#22D3EE" />
                    </linearGradient>
                  </defs>
                  <rect
                    x="2"
                    y="2"
                    width="60"
                    height="60"
                    rx="18"
                    fill="#0D1220"
                    stroke="url(#splash-eather-grad)"
                    strokeWidth="2.4"
                  />
                  <ellipse
                    cx="32"
                    cy="32"
                    rx="22"
                    ry="9.5"
                    transform="rotate(-24 32 32)"
                    stroke="url(#splash-eather-grad)"
                    strokeWidth="2"
                    opacity="0.9"
                  />
                  <path
                    d="M22 18H42M22 32H37M22 46H42M22 18V46"
                    stroke="#F8FAFC"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="43" cy="32" r="3" fill="#22D3EE" />
                </svg>
              </motion.div>
            </div>

            {/* Wordmark fades in cleanly during final 0.7s (2.30s -> 3.00s) */}
            <motion.div
              initial={
                reducedMotion
                  ? { opacity: 0, y: 0 }
                  : { opacity: 0, y: 12, letterSpacing: '0.22em' }
              }
              animate={
                reducedMotion
                  ? { opacity: 1, y: 0 }
                  : { opacity: 1, y: -12, letterSpacing: '0.12em' }
              }
              transition={
                reducedMotion
                  ? { duration: 0.3, delay: 0.1 }
                  : { duration: 0.56, delay: 2.3, ease: [0.22, 1, 0.36, 1] }
              }
              className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] whitespace-nowrap"
            >
              EATHER <span className="text-gradient-eather">AI</span>
            </motion.div>
          </div>

          <button
            type="button"
            onClick={() => setVisible(false)}
            className="absolute bottom-6 right-6 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
