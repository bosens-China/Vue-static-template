<template>
  <div class="vh-hero-gfx" aria-hidden="true">
    <svg
      class="vh-hero-svg"
      viewBox="0 0 460 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="presentation"
    >
      <defs>
        <clipPath id="hg-frame-clip">
          <rect x="1.5" y="1.5" width="457" height="317" rx="13" />
        </clipPath>
        <radialGradient id="hg-prism-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" class="hg-glow-inner" />
          <stop offset="100%" class="hg-glow-outer" />
        </radialGradient>
      </defs>

      <!-- Architectural frame -->
      <rect x="1" y="1" width="458" height="318" rx="14" class="hg-frame" />

      <!-- Subtle geometric grid -->
      <g clip-path="url(#hg-frame-clip)" class="hg-grid">
        <path
          d="M40 0V320 M80 0V320 M120 0V320 M160 0V320 M200 0V320 M240 0V320 M280 0V320 M320 0V320 M360 0V320 M400 0V320 M440 0V320"
        />
        <path d="M0 40H460 M0 80H460 M0 120H460 M0 160H460 M0 200H460 M0 240H460 M0 280H460" />
      </g>

      <!-- Corner registration marks -->
      <g class="hg-reg">
        <path d="M14 18H22 M18 14V22" />
        <path d="M438 18H446 M442 14V22" />
        <path d="M14 302H22 M18 298V306" />
        <path d="M438 302H446 M442 298V306" />
      </g>

      <!-- Technical stamps -->
      <circle cx="33" cy="18.5" r="3" class="hg-dot-accent" />
      <text x="42" y="21.5" class="hg-stamp">SFC → STATIC</text>
      <text x="30" y="304" class="hg-stamp">0 VDOM · 0 HYDRATION</text>

      <!-- Subtle emerald prism ambient wash -->
      <circle cx="224" cy="160" r="82" fill="url(#hg-prism-glow)" />

      <!-- Input conduit -->
      <path d="M148 160H190" class="hg-rail-accent" />
      <path d="M167 156.5 171 160 167 163.5" class="hg-rail-accent" />

      <!-- Branching output tracks -->
      <path d="M258 160C282 160 282 66 306 66" class="hg-rail" />
      <path d="M258 160H306" class="hg-rail" />
      <path d="M258 160C282 160 282 254 306 254" class="hg-rail-accent" />

      <!-- Input SFC Node -->
      <g>
        <rect x="24" y="84" width="124" height="152" rx="10" class="hg-card-strong" />
        <line x1="24" y1="112" x2="148" y2="112" class="hg-divider" />
        <path d="M35 94 40 103 45 94" class="hg-vue-outer" />
        <path d="M37.5 94 40 98.5 42.5 94" class="hg-vue-inner" />
        <text x="52" y="102" class="hg-node-title">App.vue</text>

        <rect x="34" y="122" width="104" height="30" rx="5" class="hg-block" />
        <text x="41" y="135" class="hg-block-label">&lt;script setup&gt;</text>
        <rect x="41" y="142" width="44" height="3" rx="1.5" class="hg-bar-2" />
        <rect x="89" y="142" width="22" height="3" rx="1.5" class="hg-bar-1" />

        <rect x="34" y="160" width="104" height="30" rx="5" class="hg-block-accent" />
        <text x="41" y="173" class="hg-block-label-accent">&lt;template&gt;</text>
        <rect x="41" y="180" width="52" height="3" rx="1.5" class="hg-bar-accent" />
        <rect x="97" y="180" width="18" height="3" rx="1.5" class="hg-bar-accent" />

        <rect x="34" y="198" width="104" height="28" rx="5" class="hg-block" />
        <text x="41" y="210" class="hg-block-label">&lt;style scoped&gt;</text>
        <rect x="41" y="217" width="38" height="3" rx="1.5" class="hg-bar-2" />

        <circle cx="148" cy="160" r="3.5" class="hg-port-accent" />
      </g>

      <!-- Minimal Compiler Prism -->
      <g>
        <circle cx="224" cy="160" r="44" class="hg-ring" />
        <polygon
          points="258,160 241,189.4 207,189.4 190,160 207,130.6 241,130.6"
          class="hg-prism"
        />
        <polygon points="224,160 241,130.6 258,160 241,189.4" class="hg-prism-facet" />
        <path d="M207 130.6 224 160 241 130.6 M224 160V189.4" class="hg-prism-hairline" />
        <path d="M213 151 224 170 235 151" class="hg-prism-mark-outer" />
        <path d="M218.5 151 224 160.5 229.5 151" class="hg-prism-mark-inner" />
        <circle cx="190" cy="160" r="3" class="hg-port-accent" />
        <circle cx="258" cy="160" r="3" class="hg-port-accent" />
        <text x="224" y="220" text-anchor="middle" class="hg-caption">AOT COMPILER</text>
      </g>

      <!-- Output Track 1: HTML -->
      <g>
        <rect x="306" y="34" width="130" height="64" rx="9" class="hg-card" />
        <circle cx="306" cy="66" r="3" class="hg-port" />
        <text x="320" y="57" class="hg-out-title">HTML</text>
        <rect x="379" y="45" width="46" height="16" rx="8" class="hg-pill" />
        <text x="402" y="56" text-anchor="middle" class="hg-pill-text">STATIC</text>
        <text x="320" y="80" class="hg-out-sub">index.html</text>
      </g>

      <!-- Output Track 2: CSS -->
      <g>
        <rect x="306" y="128" width="130" height="64" rx="9" class="hg-card" />
        <circle cx="306" cy="160" r="3" class="hg-port" />
        <text x="320" y="151" class="hg-out-title">CSS</text>
        <rect x="379" y="139" width="46" height="16" rx="8" class="hg-pill" />
        <text x="402" y="150" text-anchor="middle" class="hg-pill-text">SCOPED</text>
        <text x="320" y="174" class="hg-out-sub">pages/index.css</text>
      </g>

      <!-- Output Track 3: 0 B JS -->
      <g>
        <rect x="306" y="222" width="130" height="64" rx="9" class="hg-card-accent" />
        <circle cx="306" cy="254" r="3.5" class="hg-port-filled" />
        <text x="320" y="245" class="hg-out-title-accent">0 B JS</text>
        <rect x="379" y="233" width="46" height="16" rx="8" class="hg-pill-accent" />
        <text x="402" y="244" text-anchor="middle" class="hg-pill-text-accent">ERASED</text>
        <text x="320" y="268" class="hg-out-sub-strong">zero hydration</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.vh-hero-gfx {
  width: 100%;
  max-width: 480px;
  margin-inline: auto;
  color: var(--ink);
}
.vh-hero-svg {
  display: block;
  width: 100%;
  height: auto;
}
.hg-glow-inner {
  stop-color: var(--brand-accent);
  stop-opacity: 0.16;
}
.hg-glow-outer {
  stop-color: var(--brand-accent);
  stop-opacity: 0;
}
.hg-frame {
  fill: var(--surface);
  stroke: var(--rule);
  stroke-width: 1;
}
.hg-grid {
  stroke: var(--rule);
  stroke-width: 1;
  opacity: 0.45;
}
.hg-reg {
  stroke: var(--rule-2);
  stroke-width: 1;
  stroke-linecap: round;
}
.hg-dot-accent {
  fill: var(--brand-accent);
}
.hg-stamp,
.hg-caption {
  fill: var(--ink-3);
  font-family: var(--mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.08em;
}
.hg-rail {
  stroke: var(--rule-2);
  stroke-width: 1.25;
  stroke-linecap: round;
}
.hg-rail-accent {
  stroke: var(--brand-accent);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hg-card,
.hg-card-strong {
  fill: var(--bg);
  stroke: var(--rule-2);
  stroke-width: 1;
}
.hg-card-accent {
  fill: var(--bg);
  stroke: var(--accent-border);
  stroke-width: 1.25;
}
.hg-divider {
  stroke: var(--rule);
  stroke-width: 1;
}
.hg-vue-outer {
  stroke: var(--brand-accent);
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hg-vue-inner {
  stroke: currentColor;
  stroke-width: 1.25;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.7;
}
.hg-node-title {
  fill: currentColor;
  font-family: var(--mono);
  font-size: 11px;
  font-weight: 600;
}
.hg-block {
  fill: var(--surface);
  stroke: var(--rule);
  stroke-width: 1;
}
.hg-block-accent {
  fill: var(--accent-wash);
  stroke: var(--accent-border);
  stroke-width: 1;
}
.hg-block-label {
  fill: var(--ink-2);
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 500;
}
.hg-block-label-accent {
  fill: var(--brand-accent);
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 600;
}
.hg-bar-1 {
  fill: var(--rule);
}
.hg-bar-2 {
  fill: var(--rule-2);
}
.hg-bar-accent {
  fill: var(--accent-border);
}
.hg-ring {
  stroke: var(--rule-2);
  stroke-width: 1;
  stroke-dasharray: 2.5 3.5;
}
.hg-prism {
  fill: var(--bg);
  stroke: var(--accent-border);
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.hg-prism-facet {
  fill: var(--accent-wash);
}
.hg-prism-hairline {
  stroke: var(--rule);
  stroke-width: 1;
}
.hg-prism-mark-outer {
  stroke: var(--brand-accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hg-prism-mark-inner {
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.78;
}
.hg-port {
  fill: var(--bg);
  stroke: var(--rule-2);
  stroke-width: 1.25;
}
.hg-port-accent {
  fill: var(--bg);
  stroke: var(--brand-accent);
  stroke-width: 1.5;
}
.hg-port-filled {
  fill: var(--brand-accent);
}
.hg-out-title {
  fill: currentColor;
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 700;
}
.hg-out-title-accent {
  fill: var(--brand-accent);
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 700;
}
.hg-out-sub {
  fill: var(--ink-3);
  font-family: var(--mono);
  font-size: 9.5px;
}
.hg-out-sub-strong {
  fill: var(--ink-2);
  font-family: var(--mono);
  font-size: 9.5px;
}
.hg-pill {
  fill: var(--surface-2);
  stroke: var(--rule);
  stroke-width: 1;
}
.hg-pill-accent {
  fill: var(--accent-wash);
  stroke: var(--accent-border);
  stroke-width: 1;
}
.hg-pill-text {
  fill: var(--ink-2);
  font-family: var(--mono);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.hg-pill-text-accent {
  fill: var(--brand-accent);
  font-family: var(--mono);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
</style>
