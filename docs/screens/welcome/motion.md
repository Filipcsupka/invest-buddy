# Welcome motion spec

1. One story: the page shows how a score is built. All motion serves that; sign-in, pricing and account pages stay plain.
2. Hero: the headline rises in by line behind a mask, the sample board tilts slightly toward the pointer, and a grid spotlight on the navy panel follows the pointer. Nothing loops.
3. Score sections: nothing pins and nothing scrubs. The checklist, the group bars and both scores are in the server HTML in their final state. A section heading that is still below the fold rises word by word once, and card groups lift in once.
4. Phone: the same reveals without the pointer effects. No section pins, so the page never traps the thumb.
5. Rule set band: the page has none and no marquee. The hero aurora is the only looping effect; it pauses while it is off screen.
6. Area cards and tier cards tilt a few degrees toward the pointer on fine pointers only. The primary call to action is magnetic within 12px.
7. Lenis smooths wheel scroll on the Welcome route only. Anchor links scroll through Lenis and then move focus to the target; the sign-in dialog stops Lenis while open.
8. GSAP, ScrollTrigger and Lenis load by dynamic import after the page is interactive. The server HTML is the final state, so no JavaScript and `prefers-reduced-motion: reduce` both show the full static page with no hijacked scroll.
9. Only transform, opacity and clip-path animate. Effects pause offscreen and when the tab is hidden. No WebGL.
10. No urgency, no fake counters: every number that counts up is a SAMPLE figure computed by the real engine on fictional companies.
