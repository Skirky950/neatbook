import { countWords } from './sanitizer';
import { DEFAULT_TYPOGRAPHY } from './themes';
import type { BookProject } from './types';

const CH1_MD = `The harbor fog lifted just enough to reveal the brass weathervane atop the old customs house. Mara adjusted her canvas satchel, feeling the reassuring weight of the waterproof notebook tucked inside.

For three winters, the coastal ferries had run on paper ledgers stained with salt spray and espresso rings. Tonight, every manifest had been transcribed into clean digital editions—except one.

> "Typography is what language looks like when nobody is shouting over it," old Henrik liked to say, tapping his fountain pen against the mahogany counter.

She stepped onto the wet timber pier. A single sodium lamp hummed overhead, casting a warm amber circle across the planks.

***

Inside the chartroom, the air smelled of cedar shavings and damp wool. Three brass lanterns burned low along the drafting table, illuminating a stack of loosely bound pages waiting to be set in proper order.`;

const CH1_XHTML = `<p>The harbor fog lifted just enough to reveal the brass weathervane atop the old customs house. Mara adjusted her canvas satchel, feeling the reassuring weight of the waterproof notebook tucked inside.</p>
<p>For three winters, the coastal ferries had run on paper ledgers stained with salt spray and espresso rings. Tonight, every manifest had been transcribed into clean digital editions—except one.</p>
<blockquote><p>"Typography is what language looks like when nobody is shouting over it," old Henrik liked to say, tapping his fountain pen against the mahogany counter.</p></blockquote>
<p>She stepped onto the wet timber pier. A single sodium lamp hummed overhead, casting a warm amber circle across the planks.</p>
<hr class="scene-break" />
<p>Inside the chartroom, the air smelled of cedar shavings and damp wool. Three brass lanterns burned low along the drafting table, illuminating a stack of loosely bound pages waiting to be set in proper order.</p>`;

const CH2_MD = `When you convert raw web articles, newsletters, or Markdown drafts with generic online tools, the hidden clutter comes along for the ride: nested \`<div>\` wrappers, hardcoded \`14px\` spans, and unclosed HTML tags that fracture on Kindle or Kobo screens.

Neatbook strips every trace of web layout cruft and compiles a strict **EPUB 3** archive right inside your browser—with zero uploads to any server.

## What Makes an E-Book Feel Bookstore-Grade

- **Reflowable proportions:** Relative \`em\` sizing and clean margins so readers can adjust font size freely on any e-ink or OLED display.
- **Intentional rhythm:** Book-style indented paragraphs or crisp editorial spacing, paired with drop caps and balanced scene breaks.
- **Strict XML hygiene:** Escaped ampersands, self-closing tags, uncompressed root \`mimetype\`, and complete OPF manifests.

\`\`\`javascript
// Every EPUB is packaged locally in your browser:
const epub = await compileEpub(project);
// -> Validated EPUB 3.2 + EPUB 2 toc.ncx fallback
\`\`\`

Try switching themes in the **Design** panel or dragging your own \`.md\`, \`.html\`, \`.txt\`, or messy \`.epub\` file onto the **Import** button above.`;

const CH2_XHTML = `<p>When you convert raw web articles, newsletters, or Markdown drafts with generic online tools, the hidden clutter comes along for the ride: nested <code>&lt;div&gt;</code> wrappers, hardcoded <code>14px</code> spans, and unclosed HTML tags that fracture on Kindle or Kobo screens.</p>
<p>Neatbook strips every trace of web layout cruft and compiles a strict <strong>EPUB 3</strong> archive right inside your browser—with zero uploads to any server.</p>
<h2>What Makes an E-Book Feel Bookstore-Grade</h2>
<ul>
<li><strong>Reflowable proportions:</strong> Relative <code>em</code> sizing and clean margins so readers can adjust font size freely on any e-ink or OLED display.</li>
<li><strong>Intentional rhythm:</strong> Book-style indented paragraphs or crisp editorial spacing, paired with drop caps and balanced scene breaks.</li>
<li><strong>Strict XML hygiene:</strong> Escaped ampersands, self-closing tags, uncompressed root <code>mimetype</code>, and complete OPF manifests.</li>
</ul>
<pre><code>// Every EPUB is packaged locally in your browser:
const epub = await compileEpub(project);
// -&gt; Validated EPUB 3.2 + EPUB 2 toc.ncx fallback</code></pre>
<p>Try switching themes in the <strong>Design</strong> panel or dragging your own <code>.md</code>, <code>.html</code>, <code>.txt</code>, or messy <code>.epub</code> file onto the <strong>Import</strong> button above.</p>`;

const CH3_MD = `By dawn, the storm had passed east beyond the breakwater. Mara closed the finished volume and slid it onto the cedar shelf beside the navigational almanacs.

Good tools disappear once the work is done. What remained on the screen was simply clear, quiet, readable prose—ready for a six-inch e-ink display, a tablet in night mode, or a reader half a world away.`;

const CH3_XHTML = `<p>By dawn, the storm had passed east beyond the breakwater. Mara closed the finished volume and slid it onto the cedar shelf beside the navigational almanacs.</p>
<p>Good tools disappear once the work is done. What remained on the screen was simply clear, quiet, readable prose—ready for a six-inch e-ink display, a tablet in night mode, or a reader half a world away.</p>`;

export function createSampleBook(): BookProject {
  return {
    metadata: {
      title: 'The Saltwater Typesetter',
      author: 'Mara Lindqvist',
      language: 'en',
      description:
        'A short demonstration manuscript showing clean EPUB 3 typography, drop caps, blockquotes, scene breaks, and code blocks.',
      publisher: 'Neatbook',
      identifier: 'urn:uuid:neatbook-sample-edition-001',
    },
    chapters: [
      {
        id: 'sample_ch_1',
        title: 'Lanterns on the Pier',
        rawContent: CH1_MD,
        contentFormat: 'markdown',
        xhtmlBody: CH1_XHTML,
        wordCount: countWords(CH1_XHTML),
      },
      {
        id: 'sample_ch_2',
        title: 'Notes on Clean Typesetting',
        rawContent: CH2_MD,
        contentFormat: 'markdown',
        xhtmlBody: CH2_XHTML,
        wordCount: countWords(CH2_XHTML),
      },
      {
        id: 'sample_ch_3',
        title: 'After the Breakwater',
        rawContent: CH3_MD,
        contentFormat: 'markdown',
        xhtmlBody: CH3_XHTML,
        wordCount: countWords(CH3_XHTML),
      },
    ],
    themeId: 'classic-serif',
    typography: { ...DEFAULT_TYPOGRAPHY },
  };
}
