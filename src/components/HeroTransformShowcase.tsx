import { WarningTriangle } from 'iconoir-react';

/**
 * Pure-CSS choreographed product showcase.
 * Demonstrates:
 *  1. Messy file gliding in with a pointer & dropping into the Neatbook reader
 *  2. Raw, broken inline-HTML rendering inside the e-reader screen
 *  3. Banker's Emerald sanitization beam sweeping top-to-bottom
 *  4. Clean, typeset EPUB chapter revealing in the wake of the sweep
 */
export function HeroTransformShowcase() {
  return (
    <div
      className="relative flex min-h-[540px] w-full flex-col items-center justify-center overflow-visible py-6 sm:min-h-[590px]"
      aria-label="Animated preview showing a messy document transformed into a clean EPUB 3 chapter"
    >
      {/* Subtle reading-room ambient washes (Banker's Emerald + Antique Brass) */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div
          className="absolute right-6 top-6 h-96 w-96 rounded-full opacity-18 blur-[110px]"
          style={{ background: 'radial-gradient(circle, #1b4d3e 0%, transparent 72%)' }}
        />
        <div
          className="absolute bottom-4 left-4 h-96 w-96 rounded-full opacity-24 blur-[115px]"
          style={{ background: 'radial-gradient(circle, #a87b32 0%, transparent 74%)' }}
        />
      </div>

      {/* Main Stage Container */}
      <div className="relative flex w-full max-w-[540px] flex-col items-center justify-center">
        {/* Matte Espresso E-Reader Hardware Frame */}
        <div
          className="relative w-full max-w-[430px]"
          style={{
            background: 'linear-gradient(165deg, #2a211c 0%, #191310 100%)',
            border: '1px solid #140f0c',
            borderRadius: '14px',
            padding: '14px 14px 16px',
            boxShadow: `
              0 34px 70px -20px rgba(31, 24, 20, 0.34),
              0 10px 24px -8px rgba(31, 24, 20, 0.18),
              inset 0 1px 0 rgba(253, 251, 247, 0.1)
            `,
          }}
        >
          {/* Recessed E-Reader Screen */}
          <div
            className="relative h-[405px] overflow-hidden bg-[#faf7f0] sm:h-[425px]"
            style={{
              borderRadius: '6px',
              border: '1px solid rgba(0, 0, 0, 0.35)',
              boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.24)',
            }}
          >
            {/* Resting canvas before drop */}
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#faf7f0] px-8 text-center">
              <div className="text-[14px] font-medium text-[#5a4d43]">
                Ready for .mobi, .azw3, .epub, .docx, .fb2, .md, or .html
              </div>
            </div>

            {/* PHASE 2: Raw, Messy Unformatted Document inside E-Reader */}
            <div className="anim-raw-layer absolute inset-0 overflow-hidden bg-white p-2 text-left text-black">
              <div
                style={{
                  fontFamily: 'serif',
                  fontSize: '10.5px',
                  lineHeight: '1.18',
                  color: '#222',
                }}
              >
                <div style={{ fontSize: '9px', color: '#888', marginBottom: '2px' }}>
                  Home &gt; Fiction &gt; Chapter 1 [Print] [Share] [Prev] [Next]
                </div>
                <div style={{ fontSize: '15px', fontWeight: 700, fontFamily: 'sans-serif' }}>
                  CHAPTER 1 - Lanterns on the Pier
                </div>
                <p style={{ margin: '2px 0' }}>
                  <span style={{ fontSize: '10px', backgroundColor: '#ffffdd' }}>
                    The harbor fog lifted just enough to reveal the brass weathervane atop the old
                    customs house.
                  </span>{' '}
                  Mara adjusted her canvas satchel, feeling the reassuring weight of the waterproof
                  notebook tucked inside.
                </p>
                <p style={{ margin: '0' }}>&nbsp;</p>
                <p style={{ margin: '0' }}>&nbsp;</p>
                <p style={{ margin: '1px 0', color: '#555', fontFamily: 'sans-serif', fontSize: '9.5px' }}>
                  For three winters, the coastal ferries had run on paper ledgers stained with salt
                  spray &amp; espresso rings. Tonight, every manifest had been transcribed into
                  clean digital editions--except one.{' '}
                  <span style={{ color: '#0000ee', textDecoration: 'underline' }}>
                    [footnote_ref_1]
                  </span>
                </p>
                <p style={{ margin: '3px 0 0 18px', fontSize: '11px' }}>
                  &quot;Typography is what language looks like when nobody is shouting over it,&quot;
                  old Henrik liked to say, tapping his fountain pen against the mahogany counter.
                </p>
                <p style={{ margin: '2px 0' }}>
                  She stepped onto the wet timber pier. A single sodium lamp hummed overhead,
                  casting a warm amber circle across the planks.
                </p>
                <div style={{ margin: '4px 0', letterSpacing: '1px' }}>***</div>
                <p style={{ margin: '0', fontSize: '10px' }}>
                  Inside the chartroom, the air smelled of cedar shavings and damp wool. Three brass
                  lanterns burned low along the drafting table, illuminating a stack of loosely
                  bound pages waiting to be set in proper order.
                </p>
                <div
                  style={{
                    marginTop: '10px',
                    borderTop: '1px solid #ccc',
                    paddingTop: '4px',
                    fontSize: '9px',
                    color: '#777',
                  }}
                >
                  &lt;div style=&quot;font-size:10px;line-height:11px&quot;&gt; 42 inline styles
                </div>
              </div>
            </div>

            {/* PHASE 4: Clean Transformed Neatbook Chapter (Clip-Path Revealed) */}
            <div className="anim-clean-reveal screen-paper-grain absolute inset-0 overflow-hidden bg-[#faf7f0] text-[#1f1814]">
              {/* Clean Running Header */}
              <div className="flex items-center justify-between border-b border-[#e5ddd2] px-4 py-1.5 text-[11px] text-[#5a4d43]">
                <span>The Saltwater Typesetter</span>
                <span className="tabular-nums">Chapter 1 of 3</span>
              </div>

              {/* Clean Typeset Chapter Body */}
              <div className="px-7 py-5">
                <div className="mb-4 text-center">
                  <div className="text-[12px] text-[#5a4d43]">Chapter 1</div>
                  <h3 className="font-display mt-0.5 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-[#1f1814]">
                    Lanterns on the Pier
                  </h3>
                </div>

                <p className="text-justify text-[13px] leading-[1.6] text-[#1f1814]">
                  <span
                    className="font-display float-left pr-1.5 pt-0.5 text-[36px] font-semibold leading-[0.82] text-[#1b4d3e]"
                    aria-hidden="true"
                  >
                    T
                  </span>
                  he harbor fog lifted just enough to reveal the brass weathervane atop the old
                  customs house. Mara adjusted her canvas satchel, feeling the reassuring weight of
                  the waterproof notebook tucked inside.
                </p>

                <p className="mt-0 indent-5 text-justify text-[13px] leading-[1.6] text-[#1f1814]">
                  For three winters, the coastal ferries had run on paper ledgers stained with salt
                  spray and espresso rings. Tonight, every manifest had been transcribed into clean
                  digital editions—except one.
                </p>

                <blockquote className="my-3.5 border-l-2 border-[#a87b32] pl-3.5 text-[12.5px] leading-[1.58] text-[#5a4d43]">
                  &ldquo;Typography is what language looks like when nobody is shouting over
                  it,&rdquo; old Henrik liked to say, tapping his fountain pen against the mahogany
                  counter.
                </blockquote>

                <div className="my-3 text-center text-[11px] tracking-[0.35em] text-[#5a4d43]/70">
                  * * *
                </div>

                <p className="text-justify text-[13px] leading-[1.6] text-[#1f1814]">
                  Inside the chartroom, the air smelled of cedar shavings and damp wool. Three brass
                  lanterns burned low along the drafting table.
                </p>
              </div>
            </div>

            {/* PHASE 1B: Highlighted Drop Target Ring inside Reader */}
            <div className="anim-drop-target pointer-events-none absolute inset-3 flex items-center justify-center rounded-[6px] border-2 border-dashed border-[#1b4d3e] bg-[#1b4d3e]/10 backdrop-blur-[1px]">
              <span className="rounded-[6px] bg-[#1f1814] px-3.5 py-1.5 text-[13px] font-medium text-[#fdfbf7] shadow-md">
                Drop file to sanitize and typeset
              </span>
            </div>

            {/* PHASE 3: Banker's Emerald Sanitization Scan Beam */}
            <div className="anim-scan-beam pointer-events-none absolute inset-x-0 top-0 z-20">
              <div
                className="h-16 w-full"
                style={{
                  background:
                    'linear-gradient(180deg, transparent 0%, rgba(27, 77, 62, 0.22) 86%, rgba(168, 123, 50, 0.72) 100%)',
                }}
              />
              <div className="h-[2px] w-full bg-[#1b4d3e] shadow-[0_0_14px_2px_rgba(27,77,62,0.55)]" />
            </div>
          </div>

          {/* Minimal Hardware Chin */}
          <div className="mt-3 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-medium text-[#fcfaf9]/50">
              Neatbook Preview
            </span>
            <div className="flex items-center gap-2.5">
              <div className="hardware-grille h-4 w-7 opacity-65" aria-hidden="true" />
              <span className="h-2 w-2 rounded-full bg-[#a87b32]" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* PHASE 1A: Floating Messy File Card + Simulated Pointer Cursor */}
        <div className="anim-file-drop pointer-events-none absolute left-1/2 top-1/2 z-30 -ml-28 -mt-20 w-56 rounded-[8px] border border-[#e5ddd2] bg-white p-3.5 shadow-[0_24px_48px_-12px_rgba(31,24,20,0.3)]">
          <div className="flex items-center gap-2.5">
            <WarningTriangle
              width={20}
              height={20}
              strokeWidth={1.5}
              className="shrink-0 text-[#8c3427]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-[#1f1814]">
                raw_web_chapter.html
              </div>
              <div className="tabular-nums text-[12px] text-[#5a4d43]">
                42 inline styles, broken tags
              </div>
            </div>
          </div>
          <div className="mt-2.5 rounded bg-[#faf7f0] p-2 tabular-nums text-[11px] leading-snug text-[#5a4d43]">
            &lt;div style=&quot;font-size:10px&quot;&gt;
            <br />
            &lt;p&gt;&amp;nbsp;&amp;nbsp;&lt;/p&gt;&lt;span...
          </div>

          <svg
            width="20"
            height="22"
            viewBox="0 0 20 22"
            fill="none"
            className="absolute -bottom-3 -right-2 drop-shadow-md"
            aria-hidden="true"
          >
            <path
              d="M2 2L17 10.5L10.2 12.2L7.2 19L2 2Z"
              fill="#1f1814"
              stroke="#fdfbf7"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Floating Live Status Callout: Raw File State */}
        <div className="anim-status-raw pointer-events-none absolute -bottom-2 left-2 z-20 rounded-[6px] border border-[#e5ddd2] bg-white/95 px-3.5 py-2 text-[13px] tabular-nums shadow-lg backdrop-blur-sm sm:left-6">
          <span className="font-semibold text-[#8c3427]">Raw import</span>
          <span className="ml-2 text-[#5a4d43]">42 inline styles, empty breaks</span>
        </div>

        {/* Floating Live Status Callout: Clean Transformed State */}
        <div className="anim-status-clean pointer-events-none absolute -bottom-2 right-2 z-20 flex items-center gap-2 rounded-[6px] bg-[#1f1814] px-3.5 py-2 text-[13px] tabular-nums text-[#fdfbf7] shadow-lg sm:right-6">
          <span className="h-2 w-2 rounded-full bg-[#a87b32]" aria-hidden="true" />
          <span className="font-medium">EPUB 3.2 edition</span>
          <span className="text-[#f3eee7]">0 inline styles</span>
        </div>
      </div>

      {/* Quiet Sequence Legend (no arrows, no numbered prefixes) */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[14px] text-[#5a4d43]">
        <span>Drop messy file</span>
        <span className="text-[#e5ddd2]" aria-hidden="true">/</span>
        <span>Strip broken HTML and CSS</span>
        <span className="text-[#e5ddd2]" aria-hidden="true">/</span>
        <span className="font-medium text-[#1b4d3e]">Export clean EPUB</span>
      </div>
    </div>
  );
}
