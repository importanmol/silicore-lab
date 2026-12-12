import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/components/landing/landing.module.css';
import { LANDING_FAQ_ITEMS } from '@/lib/landing-faq';
import { getSiteUrl } from '@/lib/site-url';
import { FooterYear, LandingRuntime } from '@/components/landing/LandingRuntime';
import {
  LandingHud,
  LandingTruthTable,
} from '@/components/landing/LandingDemoController';
import LandingHero3D from '@/components/landing/LandingHero3D';
import PrefetchLabLink from '@/components/landing/PrefetchLabLink';

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  title: 'Silicore Lab: 3D Digital Electronics Lab Simulator & Virtual Breadboard Online',
  description:
    'Online digital electronics lab with a 3D virtual breadboard. Type a Boolean equation, get the truth table, and watch logic-gate ICs (7400, 7408, 7432, 7486) wire up step by step. Hindi voice guide included.',
  keywords: [
    'digital electronics lab simulator',
    'virtual breadboard',
    'online logic gate simulator',
    'truth table generator',
    'Boolean equation to circuit',
    '7400 series IC simulator',
    'digital electronics practical',
    'BTech CSE lab',
  ],
  authors: [{ name: 'importanmol' }],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  openGraph: {
    type: 'website',
    siteName: 'Silicore Lab',
    title: 'Silicore Lab: 3D Digital Electronics Lab Simulator',
    description:
      'Type a Boolean equation and watch it become a circuit on a 3D breadboard, with a truth table that checks every row.',
    url: `${SITE_URL}/`,
    locale: 'en_IN',
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: 'Silicore Lab: 3D breadboard with an OR gate IC wired to switches and an LED',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Silicore Lab: 3D Digital Electronics Lab Simulator',
    description: 'Boolean equation to truth table to a wired 3D breadboard, step by step.',
    images: [`${SITE_URL}/og-image.png`],
  },
};

function BrandChipSvg() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#f97316" />
      <rect
        x="9"
        y="9"
        width="14"
        height="14"
        rx="2"
        fill="none"
        stroke="#1a0d02"
        strokeWidth="2.4"
      />
      <path
        d="M12 5v4M16 5v4M20 5v4M12 23v4M16 23v4M20 23v4M5 12h4M5 16h4M5 20h4M23 12h4M23 16h4M23 20h4"
        stroke="#1a0d02"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function LandingPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#site`,
        url: `${SITE_URL}/`,
        name: 'Silicore Lab',
        inLanguage: 'en',
        publisher: {
          '@id': `${SITE_URL}/#author`,
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}/#app`,
        name: 'Silicore Lab',
        url: `${SITE_URL}/lab`,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Any (web browser with WebGL)',
        description:
          'Online digital electronics lab with a 3D virtual breadboard. Type a Boolean equation, get the truth table, and watch logic-gate ICs (7400, 7408, 7432, 7486) wire up step by step. Hindi voice guide included.',
        featureList: [
          '3D virtual breadboard and trainer kit',
          'Boolean equation to truth table with per-gate steps',
          'Automatic circuit assembly with IC pin numbers',
          'Hindi voice guide with play, pause and rewind',
          'Work saved in the browser (IndexedDB)',
        ],
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: 'student',
        },
        author: {
          '@id': `${SITE_URL}/#author`,
        },
      },
      {
        '@type': 'Person',
        '@id': `${SITE_URL}/#author`,
        name: 'importanmol',
        sameAs: ['https://github.com/importanmol', 'https://t.me/importanmol'],
        email: 'importanmol@gmail.com',
      },
      {
        '@type': 'FAQPage',
        mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };

  const jsonLdText = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  return (
    <div id="landing-root" className={styles.landing}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText }}
      />
      <LandingRuntime />

      <a className={styles.skip} href="#features">
        Skip to content
      </a>
      <div className={styles.bgglow} aria-hidden="true" />
      <div className={styles.grid} aria-hidden="true" />
      <LandingHero3D />

      <nav className={styles.top} aria-label="Main">
        <div className={styles.wrap}>
          <a className={styles.brand} href="#top" aria-label="Silicore Lab home">
            <BrandChipSvg />
            Silicore Lab
          </a>
          <div className={styles.links}>
            <a href="#type">How it works</a>
            <a href="#features">Features</a>
            <a href="#parts">Parts</a>
            <a href="#faq" className="keep">
              FAQ
            </a>
          </div>
          <PrefetchLabLink className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}>
            Launch lab{' '}
            <span className={styles.arr} aria-hidden="true">
              →
            </span>
          </PrefetchLabLink>
        </div>
      </nav>

      <main id="top">
        <div className={styles.story} id="story">
          {/* 0 HERO */}
          <section
            className={`${styles.scn} ${styles.heroScn}`}
            id="hero"
            aria-labelledby="h-hero"
            style={{ position: 'relative' }}
          >
            <div className={styles.wrap}>
              <div className={styles.col}>
                <span className={styles.eyebrow}>
                  <i />
                  Virtual breadboard · logic gate simulator
                </span>
                <h1 id="h-hero">
                  Your digital electronics lab, <span className={styles.acc}>in the browser.</span>
                </h1>
                <p className={styles.lead}>
                  A digital electronics lab simulator for students. Type a Boolean equation, watch
                  it become a real circuit on a 3D virtual breadboard, one wire at a time, with a
                  truth table that checks every row. A Hindi voice guide walks you through it.
                </p>
                <div className={styles.cta}>
                  <PrefetchLabLink className={`${styles.btn} ${styles.btnPrimary}`}>
                    Launch the lab{' '}
                    <span className={styles.arr} aria-hidden="true">
                      →
                    </span>
                  </PrefetchLabLink>
                  <a className={`${styles.btn} ${styles.btnGhost}`} href="#type">
                    See how it works
                  </a>
                </div>
                <div className={styles.chips} aria-label="Highlights">
                  <span className={styles.chip}>7400-series ICs</span>
                  <span className={styles.chip}>Truth tables up to 5 variables</span>
                  <span className={styles.chip}>Saves on your device</span>
                  <span className={styles.chip}>Hindi voice guide</span>
                </div>
                <div className={styles.cue} aria-hidden="true">
                  <i />
                  Scroll
                </div>
              </div>
            </div>

            {/* Fallback hero art (shown only when 3D is unavailable) */}
            <div className={styles.fallback} aria-hidden="true">
              <svg
                viewBox="0 0 640 440"
                role="img"
                aria-label="Illustration of a breadboard with an OR gate IC wired to switches and an LED"
              >
                <defs>
                  <pattern id="hp" width="14" height="14" patternUnits="userSpaceOnUse">
                    <rect x="4.5" y="4.5" width="5" height="5" rx="1.2" fill="#2b2f38" />
                  </pattern>
                  <filter id="gl" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="7" />
                  </filter>
                </defs>
                <rect x="14" y="14" width="612" height="412" rx="22" fill="#141a24" stroke="#2d3746" />
                <rect x="40" y="40" width="560" height="236" rx="10" fill="#e9e5d8" />
                <rect x="62" y="64" width="516" height="62" fill="url(#hp)" />
                <rect x="62" y="186" width="516" height="62" fill="url(#hp)" />
                <rect x="62" y="136" width="516" height="40" rx="3" fill="#d8d3c3" />
                <rect x="62" y="52" width="516" height="3" fill="#ef4444" />
                <rect x="62" y="258" width="516" height="3" fill="#3b82f6" />
                <rect x="228" y="124" width="170" height="64" rx="5" fill="#14171c" stroke="#303846" />
                <path d="M228 146a9 9 0 0 1 0 18" fill="none" stroke="#303846" strokeWidth="2" />
                <text
                  x="313"
                  y="153"
                  fill="#e5e7eb"
                  fontFamily="ui-monospace,Menlo,Consolas,monospace"
                  fontSize="15"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  74LS32
                </text>
                <text
                  x="313"
                  y="171"
                  fill="#8f9bad"
                  fontFamily="ui-monospace,Menlo,Consolas,monospace"
                  fontSize="9"
                  textAnchor="middle"
                >
                  QUAD 2-INPUT OR
                </text>
                <g fill="#b8c0cc">
                  <rect x="236" y="186" width="7" height="12" />
                  <rect x="258" y="186" width="7" height="12" />
                  <rect x="280" y="186" width="7" height="12" />
                  <rect x="302" y="186" width="7" height="12" />
                  <rect x="324" y="186" width="7" height="12" />
                  <rect x="346" y="186" width="7" height="12" />
                  <rect x="368" y="186" width="7" height="12" />
                  <rect x="236" y="114" width="7" height="12" />
                  <rect x="258" y="114" width="7" height="12" />
                  <rect x="280" y="114" width="7" height="12" />
                  <rect x="302" y="114" width="7" height="12" />
                  <rect x="324" y="114" width="7" height="12" />
                  <rect x="346" y="114" width="7" height="12" />
                  <rect x="368" y="114" width="7" height="12" />
                </g>
                <g fill="none" strokeWidth="5" strokeLinecap="round">
                  <path d="M118 330V292Q118 224 240 212" stroke="#38bdf8" />
                  <path d="M178 330V300Q178 238 262 212" stroke="#fbbf24" />
                  <path d="M283 200Q283 260 440 262Q500 264 500 330" stroke="#fb923c" />
                  <path d="M239 114Q239 76 120 70L120 56" stroke="#ef4444" />
                  <path d="M371 198Q371 236 371 260" stroke="#111827" />
                </g>
                <rect x="60" y="316" width="500" height="92" rx="12" fill="#10151d" stroke="#2d3746" />
                <g
                  fontFamily="ui-monospace,Menlo,Consolas,monospace"
                  fontSize="11"
                  fill="#93a0b3"
                  textAnchor="middle"
                >
                  <text x="118" y="396">
                    A
                  </text>
                  <text x="178" y="396">
                    B
                  </text>
                  <text x="500" y="396">
                    O0
                  </text>
                </g>
                <rect x="108" y="338" width="20" height="26" rx="4" fill="#2a3340" />
                <rect x="115" y="332" width="6" height="22" rx="3" fill="#cbd5e1" />
                <rect x="168" y="338" width="20" height="26" rx="4" fill="#2a3340" />
                <rect x="175" y="344" width="6" height="22" rx="3" fill="#cbd5e1" />
                <circle cx="500" cy="352" r="16" fill="#34d399" filter="url(#gl)" opacity=".85" />
                <circle cx="500" cy="352" r="11" fill="#34d399" />
              </svg>
            </div>

            <LandingHud />
          </section>

          {/* 1 TYPE */}
          <section className={`${styles.scn} ${styles.scnLow}`} id="type" aria-labelledby="h-type">
            <div className={styles.wrap}>
              <div className={`${styles.col} rv`}>
                <span className={styles.stepNo}>01 — WRITE</span>
                <h2 id="h-type">Write the equation. Any Boolean equation.</h2>
                <p className={styles.lead}>
                  Use the symbol keypad or type it directly: <span className={styles.mono}>·</span>{' '}
                  AND, <span className={styles.mono}>+</span> OR,{' '}
                  <span className={styles.mono}>⊕</span> XOR, <span className={styles.mono}>⊙</span>{' '}
                  XNOR, <span className={styles.mono}>↑</span> NAND,{' '}
                  <span className={styles.mono}>↓</span> NOR and{' '}
                  <span className={styles.mono}>′</span> for NOT. Brackets work too.
                </p>
                <div className={styles.card} aria-label="Equation box example">
                  <div className={styles.eq}>
                    <span className={styles.k}>Y =</span>
                    <span className={styles.typed}>A + B</span>
                    <span className={styles.tag}>1 step</span>
                  </div>
                  <div className={styles.keys} aria-hidden="true">
                    <span>A</span>
                    <span>B</span>
                    <span>·</span>
                    <span>+</span>
                    <span>⊕</span>
                    <span>↑</span>
                    <span>Ā</span>
                  </div>
                  <div className={styles.bind} aria-hidden="true">
                    <span>
                      A → <b>I0</b>
                    </span>
                    <span>
                      B → <b>I1</b>
                    </span>
                    <span>
                      LED → <b>O0</b>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2 BUILD */}
          <section className={`${styles.scn} ${styles.scnLow}`} id="build" aria-labelledby="h-build">
            <div className={styles.wrap}>
              <div className={`${styles.col} rv`}>
                <span className={styles.stepNo}>02 — BUILD</span>
                <h2 id="h-build">Watch it assemble, one wire at a time.</h2>
                <p className={styles.lead}>
                  Every IC, power wire and signal wire goes in with its real pin number while a
                  Hindi voice explains the step. Pause, rewind or slow it down like a music player.
                </p>
                <div className={styles.card}>
                  <ol className={styles.steps}>
                    <li>
                      <span>
                        Place <code>IC 7432</code> (quad 2-input OR) on the breadboard
                      </span>
                    </li>
                    <li>
                      <span>
                        <code>Pin 14</code> → +5V rail
                      </span>
                    </li>
                    <li>
                      <span>
                        <code>Pin 7</code> → GND rail
                      </span>
                    </li>
                    <li>
                      <span>
                        Switch A → <code>Pin 1</code>, switch B → <code>Pin 2</code>
                      </span>
                    </li>
                    <li>
                      <span>
                        <code>Pin 3</code> → LED <code>O0</code>
                      </span>
                    </li>
                  </ol>
                  <div className={styles.say} lang="hi">
                    <small lang="en">Voice guide · हिंदी</small>
                    अब हम ब्रेडबोर्ड पर आईसी 7432 लगा रहे हैं। यह एक क्वाड टू-इनपुट ऑर गेट है।
                  </div>
                  <div className={styles.player} aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M6 6h2v12H6zM9.5 12 18 6v12z" />
                    </svg>
                    <span className={styles.play}>
                      <svg viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                    <svg viewBox="0 0 24 24">
                      <path d="M16 6h2v12h-2zM6 18V6l8.5 6z" />
                    </svg>
                    <span className={styles.bar}>
                      <i />
                    </span>
                    <em>1×</em>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3 VERIFY */}
          <section className={`${styles.scn} ${styles.scnLow}`} id="verify" aria-labelledby="h-verify">
            <div className={styles.wrap}>
              <div className={`${styles.col} rv`} style={{ width: 'min(560px,100%)' }}>
                <span className={styles.stepNo}>03 — VERIFY</span>
                <h2 id="h-verify">Every row checked. Click one to flip the switches.</h2>
                <p className={styles.lead}>
                  The truth table is built from your equation, one column per gate, with the pin
                  each step appears on. Pick a row and the 3D switches follow.
                </p>
                <div className={styles.card}>
                  <div className={styles.tscroll}>
                    <LandingTruthTable />
                  </div>
                  <div className={styles.badge}>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                    <span>Circuit verified: 4 of 4 rows match the equation.</span>
                  </div>
                  <p className={styles.hint}>Tip: rows are clickable (and keyboard friendly).</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className={styles.solid}>
          <section className={styles.blk} id="features" aria-labelledby="h-feat">
            <div className={styles.wrap}>
              <div className={`${styles.head} rv`}>
                <span className={styles.eyebrow}>What you get</span>
                <h2 id="h-feat">A full digital electronics lab bench. No queue for the kit.</h2>
                <p className={styles.lead}>
                  Built for CSE students who need lab practice before the viva, and for teachers who
                  want every student to try every circuit.
                </p>
              </div>
              <div className={styles.grid3}>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="6" width="18" height="12" rx="2" />
                      <path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" />
                    </svg>
                  </div>
                  <h3>A 3D trainer kit</h3>
                  <p>
                    Breadboards, 16 toggle switches, 16 LEDs, seven-segment displays, pulsers,
                    clocks and a logic probe, laid out like the real kit panel.
                  </p>
                </article>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <path d="M4 6h16M4 12h10M4 18h16" />
                      <path d="m17 10 3 2-3 2" />
                    </svg>
                  </div>
                  <h3>Equation to truth table</h3>
                  <p>
                    Type an equation and get the full truth table with a column for every gate and
                    the exact IC pin each step appears on.
                  </p>
                </article>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
                      <circle cx="12" cy="12" r="3.5" />
                    </svg>
                  </div>
                  <h3>Circuits that assemble themselves</h3>
                  <p>
                    The ICs and wires are placed for you, step by step, and the result is checked
                    against the truth table.
                  </p>
                </article>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2" />
                    </svg>
                  </div>
                  <h3>Hindi voice guide</h3>
                  <p>
                    A Spotify-style player narrates each step in Hindi. Pause it, go back, change
                    the speed and replay anything you missed.
                  </p>
                </article>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <path d="M4 18c4 0 3-12 8-12s4 12 8 12" />
                      <circle cx="4" cy="18" r="1.4" />
                      <circle cx="20" cy="18" r="1.4" />
                    </svg>
                  </div>
                  <h3>Jumper wires you can bend</h3>
                  <p>
                    Pick a wire up by its curve, bend it, or move either plug to another hole.
                    Nothing is erased when you rearrange.
                  </p>
                </article>
                <article className={`${styles.feat} rv`}>
                  <div className={styles.ic}>
                    <svg viewBox="0 0 24 24">
                      <path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z" />
                      <path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7" />
                    </svg>
                  </div>
                  <h3>Your work stays with you</h3>
                  <p>
                    Circuits and settings are saved in your own browser, so you can close the tab
                    and pick up exactly where you left off.
                  </p>
                </article>
              </div>
            </div>
          </section>

          <section className={styles.blk} id="parts" style={{ paddingTop: 0 }} aria-labelledby="h-parts">
            <div className={styles.wrap}>
              <div className={`${styles.head} rv`}>
                <span className={styles.eyebrow}>Parts library</span>
                <h2 id="h-parts">The ICs from your lab manual.</h2>
                <p className={styles.lead}>
                  Pick any chip, see its pinout, and drop it on the breadboard. Power pins are
                  always 14 (+5V) and 7 (GND).
                </p>
              </div>
              <div className={styles.parts}>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7400</div>
                  <b>Quad NAND</b>
                  <span>
                    2-input
                    <br />
                    gate 1: 1,2 → 3
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7402</div>
                  <b>Quad NOR</b>
                  <span>
                    2-input, reversed
                    <br />
                    gate 1: 2,3 → 1
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7404</div>
                  <b>Hex NOT</b>
                  <span>
                    inverter
                    <br />1 → 2, 3 → 4
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7408</div>
                  <b>Quad AND</b>
                  <span>
                    2-input
                    <br />
                    gate 1: 1,2 → 3
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7432</div>
                  <b>Quad OR</b>
                  <span>
                    2-input
                    <br />
                    gate 1: 1,2 → 3
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7486</div>
                  <b>Quad XOR</b>
                  <span>
                    2-input
                    <br />
                    gate 1: 1,2 → 3
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>74266</div>
                  <b>Quad XNOR</b>
                  <span>
                    2-input
                    <br />
                    gate 1: 1,2 → 3
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7410</div>
                  <b>Triple NAND</b>
                  <span>
                    3-input
                    <br />
                    gate 1: 1,2,13 → 12
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7411</div>
                  <b>Triple AND</b>
                  <span>
                    3-input
                    <br />
                    gate 1: 1,2,13 → 12
                  </span>
                </div>
                <div className={`${styles.part} rv`}>
                  <div className={styles.dip}>7420</div>
                  <b>Dual NAND</b>
                  <span>
                    4-input
                    <br />
                    gate 1: 1,2,4,5 → 6
                  </span>
                </div>
              </div>
              <p className={styles.note}>
                …plus flip-flops, counters, shift registers, decoders, multiplexers, memory and
                passive parts in the component library.
              </p>
            </div>
          </section>

          <section className={styles.blk} id="faq" style={{ paddingTop: 0 }} aria-labelledby="h-faq">
            <div className={styles.wrap}>
              <div className={`${styles.head} rv`}>
                <span className={styles.eyebrow}>Questions</span>
                <h2 id="h-faq">Good to know.</h2>
              </div>
              <div className={`${styles.faq} rv`}>
                {LANDING_FAQ_ITEMS.map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section className={styles.final} aria-labelledby="h-final">
            <div className={styles.wrap}>
              <div className={`${styles.box} rv`}>
                <h2 id="h-final">Walk into your next lab already knowing the circuit.</h2>
                <p className={styles.lead}>Open the bench, type an equation and see it work.</p>
                <div className={styles.cta}>
                  <Link className={`${styles.btn} ${styles.btnPrimary}`} href="/lab" prefetch={false}>
                    Launch the lab{' '}
                    <span className={styles.arr} aria-hidden="true">
                      →
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <footer className={styles.siteFooter} role="contentinfo">
            <div className={styles.wrap}>
              <div className={styles.fgrid}>
                <div className={styles.fbrand}>
                  <a className={styles.brand} href="#top" aria-label="Silicore Lab home">
                    <BrandChipSvg />
                    Silicore Lab
                  </a>
                  <p>
                    A 3D digital electronics lab simulator and virtual breadboard for students.
                    Practise logic gates, truth tables and IC wiring from any browser.
                  </p>
                </div>
                <nav aria-label="Footer">
                  <h4>Explore</h4>
                  <ul>
                    <li>
                      <Link href="/lab" prefetch={false}>
                        Launch the lab
                      </Link>
                    </li>
                    <li>
                      <a href="#type">How it works</a>
                    </li>
                    <li>
                      <a href="#features">Features</a>
                    </li>
                    <li>
                      <a href="#parts">IC parts library</a>
                    </li>
                    <li>
                      <a href="#faq">FAQ</a>
                    </li>
                  </ul>
                </nav>
                <div className={styles.social}>
                  <h4>Connect</h4>
                  <ul>
                    <li>
                      <a
                        className={styles.gh}
                        href="https://github.com/importanmol"
                        target="_blank"
                        rel="me noopener noreferrer"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" />
                        </svg>
                        GitHub <span>@importanmol</span>
                      </a>
                    </li>
                    <li>
                      <a
                        className={styles.tg}
                        href="https://t.me/importanmol"
                        target="_blank"
                        rel="me noopener noreferrer"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M21.9 4.1 2.8 11.4c-1.3.5-1.3 1.3-.2 1.6l4.9 1.5 1.9 5.8c.2.6.1.8.7.8.5 0 .7-.2 1-.5l2.4-2.3 4.9 3.6c.9.5 1.5.2 1.8-.8l3.2-15.1c.3-1.3-.5-1.9-1.5-1.9ZM8.4 13.6l9.7-6.1c.5-.3.9-.1.5.2l-8.1 7.3-.3 3.4-1.8-4.8Z" />
                        </svg>
                        Telegram <span>@importanmol</span>
                      </a>
                    </li>
                    <li>
                      <a href="mailto:importanmol@gmail.com?subject=Silicore%20Lab%20feedback">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="m3.5 7 8.5 6 8.5-6" />
                        </svg>
                        Contact &amp; feedback
                      </a>
                    </li>
                    <li style={{ paddingLeft: '29px' }}>
                      <a href="mailto:importanmol@gmail.com">importanmol@gmail.com</a>
                    </li>
                  </ul>
                </div>
              </div>
              <div className={styles.fbase}>
                <span>
                  © <FooterYear /> Silicore Lab. Built by{' '}
                  <a
                    href="https://github.com/importanmol"
                    target="_blank"
                    rel="me noopener noreferrer"
                  >
                    importanmol
                  </a>
                  .
                </span>
                <span>
                  Not affiliated with any trainer-kit manufacturer. Product and IC names belong to
                  their owners.
                </span>
              </div>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
