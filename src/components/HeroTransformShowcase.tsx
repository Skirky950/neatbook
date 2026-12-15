import { FileWarning } from 'lucide-react';

/**
 * Framer-inspired pure-CSS choreographed product showcase.
 * Demonstrates:
 *  1. Messy file gliding in with a cursor & dropping into the Neatbook reader
 *  2. Raw, broken inline-HTML rendering inside the e-reader screen
 *  3. Turquoise sanitization beam sweeping top-to-bottom
 *  4. Clean, modern typeset EPUB chapter revealing in the wake of the sweep
 */
export function HeroTransformShowcase() {
  return (
    <div
      className="relative flex min-h-[540px] w-full flex-col items-center justify-center overflow-visible py-6 sm:min-h-[590px]"
      aria-label="Animated preview showing a messy document transformed into a clean EPUB 3 chapter"
    >
      {/* Soft luminous ambient background washes (Turquoise + Desert Sand) */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div
          className="absolute right-6 top-6 h-96 w-96 rounded-full opacity-40 blur-[110px]"
          style={{ background: 'radial-gradient(circle, #48e5c2 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-4 left-4 h-96 w-96 rounded-full opacity-70 blur-[115px]"
          style={{ background: 'radial-gradient(circle, #f3d3bd 0%, transparent 72%)' }}
        />
      </div>

      {/* Main Stage Container */}
      <div className="relative flex w-full max-w-[540px] flex-col items-center justify-center">
        {/* Matte Graphite E-Reader Hardware Frame */}
        <div
          className="relative w-full max-w-[430px]"
          style={{
            background: 'linear-gradient(165deg, #3f3f3f 0%, #2a2a2a 100%)',
            border: '1px solid #242424',
            borderRadius: '16px',
            padding: '14px 14px 16px',
            boxShadow: `
              0 34px 70px -20px rgba(51, 51, 51, 0.32),
              0 10px 24px -8px rgba(51, 51, 51, 0.16),
              inset 0 1px 0 rgba(255, 255, 255, 0.1)
            `,
          }}
        >
          {/* Recessed E-Reader Screen */}
          <div
            className="relative h-[405px] overflow-hidden bg-[#faf7f0] sm:h-[425px]"
            style={{
              borderRadius: '6px',
              border: '1px solid rgba(0, 0, 0, 0.3)',
              boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.22)',
            }}
          >
            {/* Resting subtle canvas before drop */}
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#fcfaf9] px-8 text-center">
              <div className="text-xs font-medium text-[#5e5e5e]/60">
                Ready for .epub, .md, .html, or .txt
              </div>
            </div>

            {/* PHASE 2: Raw, Messy Unformatted Document inside E-Reader */}
            <div className="anim-raw-layer absolute inset-0 overflow-hidden bg-white p-2 text-left text-black">
              <div
                style={{
                  fontFamily: '"Times New Roman", Times, serif',
                  fontSize: '10.5px',
                  lineHeight: '1.16',
                  color: '#222',
                }}
              >
                <div style={{ fontSize: '9px', color: '#888', marginBottom: '2px' }}>
                  Home &gt; Fiction &gt; Chapter 1 [Print] [Share] [Prev] [Next]
                </div>
                <div style={{ fontSize: '15px', fontWeight: 700, fontFamily: 'Arial, sans-serif' }}>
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
                <p style={{ margin: '1px 0', color: '#555', fontFamily: 'Verdana, sans-serif', fontSize: '9.5px' }}>
                  For three winters, the coastal ferries had run on paper ledgers stained with salt
                  spray &amp; espresso rings. Tonight, every manifest had been transcribed into
                  clean digital editions--except one.{' '}
                  <span style={{ color: '#0000ee', textDecoration: 'underline' }}>
                    [footnote_ref_01]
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
                  &lt;div style=&quot;font-size:10px;line-height:11px&quot;&gt; · 42 inline styles
                </div>
              </div>
            </div>

            {/* PHASE 4: Clean, Modern Transformed Neatbook Chapter (Clip-Path Revealed!) */}
            <div className="anim-clean-reveal screen-paper-grain absolute inset-0 overflow-hidden bg-[#faf7f0] text-[#1d1b18]">
              {/* Clean Running Header */}
              <div className="flex items-center justify-between border-b border-black/8 px-4 py-1.5 text-[10px] text-black/45">
                <span>The Saltwater Typesetter</span>
                <span className="tabular-nums">01 / 03</span>
              </div>

              {/* Clean Typeset Chapter Body */}
              <div
                className="px-7 py-5"
                style={{
                  fontFamily: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
                }}
              >
                <div className="mb-4 text-center">
                  <div className="text-[9.5px] uppercase tracking-[0.2em] text-black/50">
                    Chapter 1
                  </div>
                  <h3 className="mt-1 text-[20px] font-semibold leading-tight text-[#161412]">
                    Lanterns on the Pier
                  </h3>
                </div>

                <p className="text-justify text-[12.5px] leading-[1.68] text-[#1d1b18]">
                  <span
                    className="float-left pr-1.5 pt-0.5 text-[36px] font-bold leading-[0.82]"
                    aria-hidden="true"
                  >
                    T
                  </span>
                  he harbor fog lifted just enough to reveal the brass weathervane atop the old
                  customs house. Mara adjusted her canvas satchel, feeling the reassuring weight of
                  the waterproof notebook tucked inside.
                </p>

                <p className="mt-0 indent-5 text-justify text-[12.5px] leading-[1.68] text-[#1d1b18]">
                  For three winters, the coastal ferries had run on paper ledgers stained with salt
                  spray and espresso rings. Tonight, every manifest had been transcribed into clean
                  digital editions—except one.
                </p>

                <blockquote className="my-3.5 border-l-2 border-[#c9b99e] pl-3.5 text-[12px] italic leading-[1.62] text-[#464038]">
                  &ldquo;Typography is what language looks like when nobody is shouting over
                  it,&rdquo; old Henrik liked to say, tapping his fountain pen against the mahogany
                  counter.
                </blockquote>

                <div className="my-3 text-center text-[11px] tracking-[0.35em] text-black/45">
                  * * *
                </div>

                <p className="text-justify text-[12.5px] leading-[1.68] text-[#1d1b18]">
                  Inside the chartroom, the air smelled of cedar shavings and damp wool. Three brass
                  lanterns burned low along the drafting table.
                </p>
              </div>
            </div>

            {/* PHASE 1B: Highlighted Drop Target Ring inside Reader */}
            <div className="anim-drop-target pointer-events-none absolute inset-3 flex items-center justify-center rounded-md border-2 border-dashed border-[#48e5c2] bg-[#48e5c2]/12 backdrop-blur-[1px]">
              <span className="rounded-md bg-[#333333] px-3 py-1.5 text-xs font-medium text-[#fcfaf9] shadow-md">
                Drop file to sanitize &amp; typeset
              </span>
            </div>

            {/* PHASE 3: Luminous Turquoise Sanitization Scan Beam */}
            <div className="anim-scan-beam pointer-events-none absolute inset-x-0 top-0 z-20">
              <div
                className="h-16 w-full"
                style={{
                  background:
                    'linear-gradient(180deg, transparent 0%, rgba(72, 229, 194, 0.28) 88%, rgba(72, 229, 194, 0.95) 100%)',
                }}
              />
              <div className="h-[2px] w-full bg-[#48e5c2] shadow-[0_0_16px_3px_rgba(72,229,194,0.85)]" />
            </div>
          </div>

          {/* Minimal Hardware Chin */}
          <div className="mt-3 flex items-center justify-between px-1.5">
            <span className="text-[10px] font-medium tracking-wide text-white/40">
              Neatbook Preview
            </span>
            <div className="flex items-center gap-2.5">
              <div className="hardware-grille h-4 w-7 opacity-65" aria-hidden="true" />
              <span className="h-2 w-2 rounded-full bg-[#48e5c2]" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* PHASE 1A: Floating Messy File Card + Simulated Pointer Cursor */}
        <div className="anim-file-drop pointer-events-none absolute left-1/2 top-1/2 z-30 -ml-28 -mt-20 w-56 rounded-lg bg-white p-3.5 shadow-[0_24px_48px_-12px_rgba(51,51,51,0.3)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#f3d3bd]/65 text-[#333333]">
              <FileWarning className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#333333]">
                raw_web_chapter.html
              </div>
              <div className="text-[10px] text-[#5e5e5e]">42 inline styles · broken tags</div>
            </div>
          </div>
          <div className="mt-2.5 rounded bg-[#fcfaf9] p-2 font-mono text-[9.5px] leading-snug text-[#5e5e5e]">
            &lt;div style=&quot;font-size:10px&quot;&gt;
            <br />
            &lt;p&gt;&amp;nbsp;&amp;nbsp;&lt;/p&gt;&lt;span...
          </div>

          {/* Crisp Simulated Pointer Cursor */}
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
              fill="#333333"
              stroke="#fcfaf9"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Floating Live Status Callout: Raw File State */}
        <div className="anim-status-raw pointer-events-none absolute -bottom-2 left-2 z-20 rounded-lg bg-white/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur-sm sm:left-6">
          <span className="font-medium text-[#333333]">Raw import</span>
          <span className="ml-2 text-[#5e5e5e]">42 inline styles · broken breaks</span>
        </div>

        {/* Floating Live Status Callout: Clean Transformed State */}
        <div className="anim-status-clean pointer-events-none absolute -bottom-2 right-2 z-20 flex items-center gap-2 rounded-lg bg-[#333333] px-3.5 py-2 text-xs text-[#fcfaf9] shadow-lg sm:right-6">
          <span className="h-2 w-2 rounded-full bg-[#48e5c2]" />
          <span className="font-medium">Transformed to EPUB 3.2</span>
          <span className="text-[#f3d3bd]">0 inline styles</span>
        </div>
      </div>

      {/* Subtle Choreographed Sequence Legend */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs text-[#5e5e5e]">
        <span>1. Drop messy file</span>
        <span className="text-[#333333]/20">→</span>
        <span>2. Strip broken HTML &amp; CSS</span>
        <span className="text-[#333333]/20">→</span>
        <span className="font-medium text-[#333333]">3. Clean modern EPUB</span>
      </div>
    </div>
  );
}
