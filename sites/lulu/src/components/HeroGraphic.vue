<template>
  <div class="lulu-hero-art" aria-hidden="true">
    <svg
      class="lulu-hero-svg"
      viewBox="0 0 480 392"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="presentation"
    >
      <defs>
        <radialGradient id="lulu-hg-glow" cx="56%" cy="46%" r="52%">
          <stop offset="0%" style="stop-color: var(--ui-blue, #2a80eb); stop-opacity: 0.22" />
          <stop offset="68%" style="stop-color: var(--ui-blue, #2a80eb); stop-opacity: 0.05" />
          <stop offset="100%" style="stop-color: var(--ui-blue, #2a80eb); stop-opacity: 0" />
        </radialGradient>
        <pattern id="lulu-hg-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" class="hg-dot" />
        </pattern>
        <filter id="lulu-hg-shadow" x="-10%" y="-10%" width="120%" height="126%">
          <feDropShadow
            dx="0"
            dy="10"
            stdDeviation="14"
            flood-color="#09090b"
            flood-opacity="0.1"
          />
        </filter>
        <filter id="lulu-hg-shadow-sm" x="-12%" y="-12%" width="124%" height="132%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#09090b" flood-opacity="0.08" />
        </filter>
      </defs>

      <!-- Subtle dot-grid canvas & live accent ambient glow -->
      <rect x="8" y="8" width="464" height="376" rx="22" fill="url(#lulu-hg-dots)" />
      <ellipse cx="268" cy="184" rx="212" ry="164" fill="url(#lulu-hg-glow)" />

      <!-- Accent connector hairlines linking Token Swatches -> Modal Card -> Controls -->
      <path
        d="M196 78 C236 78, 232 108, 260 108"
        class="hg-accent-stroke"
        stroke-width="1.25"
        stroke-dasharray="4 4"
        stroke-opacity="0.55"
      />
      <circle cx="196" cy="78" r="3" class="hg-accent-fill" />
      <path
        d="M148 276 L148 250"
        class="hg-accent-stroke"
        stroke-width="1.25"
        stroke-dasharray="3 3"
        stroke-opacity="0.45"
      />

      <!-- Layer 1 (Top-Left): Live CSS Token Swatch Palette Card -->
      <g filter="url(#lulu-hg-shadow-sm)">
        <rect x="20" y="24" width="184" height="104" rx="14" class="hg-card" />
        <rect x="20.5" y="24.5" width="183" height="103" rx="13.5" class="hg-border" />
      </g>
      <text x="36" y="47" class="hg-mono-label">CSS TOKENS</text>
      <rect x="128" y="34" width="60" height="18" rx="9" class="hg-accent-soft" />
      <text x="158" y="46.5" text-anchor="middle" class="hg-mono-accent">--ui-blue</text>

      <!-- Swatch circles: Active Primary (ring), Dark-Blue, Emerald, Amber -->
      <circle
        cx="48"
        cy="78"
        r="15"
        class="hg-accent-stroke"
        stroke-width="1.5"
        stroke-opacity="0.45"
      />
      <circle cx="48" cy="78" r="11" class="hg-accent-fill" />
      <circle cx="84" cy="78" r="11" class="hg-accent-dark-fill" />
      <circle cx="120" cy="78" r="11" class="hg-green-fill" />
      <circle cx="156" cy="78" r="11" class="hg-orange-fill" />

      <rect x="36" y="104" width="76" height="6" rx="3" class="hg-line-muted" />
      <rect x="120" y="104" width="52" height="6" rx="3" class="hg-accent-soft-bar" />

      <!-- Layer 2 (Top-Right): Floating LuBadge & Zero-VDOM Status Card -->
      <g filter="url(#lulu-hg-shadow-sm)">
        <rect x="314" y="22" width="146" height="72" rx="14" class="hg-card" />
        <rect x="314.5" y="22.5" width="145" height="71" rx="13.5" class="hg-border" />
      </g>
      <rect x="330" y="40" width="64" height="24" rx="7" class="hg-surface" />
      <rect x="330.5" y="40.5" width="63" height="23" rx="6.5" class="hg-border" />
      <text x="362" y="55.5" text-anchor="middle" class="hg-ui-sm">LuBadge</text>
      <rect x="384" y="33" width="26" height="16" rx="8" class="hg-accent-fill" />
      <text x="397" y="44" text-anchor="middle" class="hg-white-xs">54</text>
      <circle cx="334" cy="78" r="3.5" class="hg-green-fill" />
      <text x="344" y="81.5" class="hg-mono-sub">0 B JS static</text>

      <!-- Layer 3 (Center): Primary LuLu Modal / Component Surface Card -->
      <g filter="url(#lulu-hg-shadow)">
        <rect x="78" y="86" width="332" height="236" rx="16" class="hg-card-main" />
        <rect x="78.5" y="86.5" width="331" height="235" rx="15.5" class="hg-border" />
      </g>

      <!-- Modal Header Bar -->
      <path d="M79 128 H409" class="hg-divider" />
      <rect x="96" y="100" width="16" height="16" rx="5" class="hg-accent-soft" />
      <circle cx="104" cy="108" r="3.5" class="hg-accent-fill" />
      <text x="120" y="112" class="hg-card-title">LuDialog · Component Primitives</text>
      <path
        d="M386 103 L394 111 M394 103 L386 111"
        class="hg-icon-stroke"
        stroke-width="1.6"
        stroke-linecap="round"
      />

      <!-- Focused LuInput Primitive with live accent focus ring -->
      <rect
        x="96"
        y="142"
        width="296"
        height="34"
        rx="8"
        class="hg-accent-stroke"
        stroke-width="4"
        stroke-opacity="0.16"
      />
      <rect x="96" y="142" width="296" height="34" rx="8" class="hg-input-bg" />
      <rect x="96.5" y="142.5" width="295" height="33" rx="7.5" class="hg-accent-stroke" />
      <circle cx="113" cy="158" r="4.5" class="hg-icon-stroke" stroke-width="1.4" />
      <path
        d="M116.5 161.5 L120 165"
        class="hg-icon-stroke"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <text x="129" y="163" class="hg-mono-text">--ui-blue: live-theme</text>
      <rect x="263" y="151" width="1.6" height="16" rx="0.8" class="hg-accent-fill" />

      <!-- LuTag Pill Row -->
      <rect x="96" y="190" width="62" height="22" rx="11" class="hg-accent-fill" />
      <text x="127" y="204.5" text-anchor="middle" class="hg-white-xs">0 B JS</text>

      <rect x="166" y="190" width="76" height="22" rx="11" class="hg-accent-soft" />
      <rect
        x="166.5"
        y="190.5"
        width="75"
        height="21"
        rx="10.5"
        class="hg-accent-stroke"
        stroke-opacity="0.35"
      />
      <text x="204" y="204.5" text-anchor="middle" class="hg-mono-accent">LuTokens</text>

      <rect x="250" y="190" width="66" height="22" rx="11" class="hg-green-soft" />
      <text x="283" y="204.5" text-anchor="middle" class="hg-green-text">HTML5</text>

      <rect x="324" y="190" width="68" height="22" rx="11" class="hg-surface" />
      <rect x="324.5" y="190.5" width="67" height="21" rx="10.5" class="hg-border" />
      <text x="358" y="204.5" text-anchor="middle" class="hg-ui-xs">A11y</text>

      <!-- LuSwitch Row (ON in var(--ui-blue) + OFF neutral) & LuProgress Bar -->
      <rect x="96" y="226" width="38" height="20" rx="10" class="hg-accent-fill" />
      <circle cx="124" cy="236" r="7" fill="#ffffff" />
      <rect x="144" y="232" width="74" height="7" rx="3.5" class="hg-line-strong" />

      <rect x="242" y="226" width="38" height="20" rx="10" class="hg-switch-off" />
      <circle cx="252" cy="236" r="7" class="hg-card-main" />
      <rect x="290" y="232" width="56" height="7" rx="3.5" class="hg-line-muted" />

      <!-- Progress bar -->
      <rect x="96" y="258" width="296" height="6" rx="3" class="hg-surface" />
      <rect x="96" y="258" width="228" height="6" rx="3" class="hg-accent-fill" />

      <!-- Modal Action Footer: LuButton Default + Primary -->
      <rect x="228" y="278" width="74" height="30" rx="7" class="hg-surface" />
      <rect x="228.5" y="278.5" width="73" height="29" rx="6.5" class="hg-border" />
      <text x="265" y="297" text-anchor="middle" class="hg-ui-sm">Inspect</text>

      <rect x="310" y="278" width="82" height="30" rx="7" class="hg-accent-fill" />
      <text x="351" y="297" text-anchor="middle" class="hg-white-sm">Deploy</text>

      <!-- Layer 4 (Bottom-Left): Floating Form Controls Micro-Card -->
      <g filter="url(#lulu-hg-shadow-sm)">
        <rect x="20" y="278" width="178" height="88" rx="14" class="hg-card" />
        <rect x="20.5" y="278.5" width="177" height="87" rx="13.5" class="hg-border" />
      </g>
      <!-- Checked Checkbox -->
      <rect x="36" y="296" width="18" height="18" rx="5" class="hg-accent-fill" />
      <path
        d="M41 305 L44 308.5 L50 301.5"
        stroke="#ffffff"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <rect x="64" y="301" width="84" height="7" rx="3.5" class="hg-line-strong" />

      <!-- Selected Radio -->
      <circle cx="45" cy="338" r="8.5" class="hg-accent-stroke" stroke-width="1.8" />
      <circle cx="45" cy="338" r="4" class="hg-accent-fill" />
      <rect x="64" y="334" width="66" height="7" rx="3.5" class="hg-line-muted" />
      <rect x="142" y="330" width="40" height="16" rx="8" class="hg-accent-soft" />
      <text x="162" y="341" text-anchor="middle" class="hg-mono-accent">CSS</text>
    </svg>
  </div>
</template>

<style scoped>
.lulu-hero-art {
  width: 100%;
  max-width: 492px;
}

.lulu-hero-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}

.hg-dot {
  fill: var(--site-dot-color, rgba(15, 23, 42, 0.085));
}

.hg-card {
  fill: var(--ui-white, #ffffff);
}

.hg-card-main {
  fill: var(--ui-white, #ffffff);
}

.hg-input-bg {
  fill: var(--ui-page-bg, #ffffff);
}

.hg-surface {
  fill: var(--site-surface, #f8fafc);
}

.hg-border {
  fill: none;
  stroke: var(--site-border, #d0d0d5);
  stroke-width: 1;
}

.hg-divider {
  stroke: var(--site-border-subtle, #ededef);
  stroke-width: 1;
}

.hg-accent-fill {
  fill: var(--ui-blue, #2a80eb);
}

.hg-accent-dark-fill {
  fill: var(--ui-dark-blue, #0057c3);
}

.hg-accent-soft {
  fill: var(--ui-blue, #2a80eb);
  fill-opacity: 0.12;
}

.hg-accent-soft-bar {
  fill: var(--ui-blue, #2a80eb);
  fill-opacity: 0.3;
}

.hg-accent-stroke {
  fill: none;
  stroke: var(--ui-blue, #2a80eb);
}

.hg-green-fill {
  fill: var(--ui-green, #1cad70);
}

.hg-green-soft {
  fill: var(--ui-green, #1cad70);
  fill-opacity: 0.14;
}

.hg-green-text {
  fill: var(--ui-green, #1cad70);
  font-family: var(--ui-font-mono);
  font-size: 10px;
  font-weight: 600;
}

.hg-orange-fill {
  fill: var(--ui-orange, #f59b00);
}

.hg-switch-off {
  fill: var(--site-border, #d0d0d5);
}

.hg-line-strong {
  fill: var(--ui-dark, #4c5161);
  fill-opacity: 0.34;
}

.hg-line-muted {
  fill: var(--ui-gray, #767f90);
  fill-opacity: 0.28;
}

.hg-icon-stroke {
  fill: none;
  stroke: var(--ui-gray, #767f90);
}

.hg-card-title {
  fill: var(--ui-heading, #1e2433);
  font-family: var(--ui-font-sans);
  font-size: 12px;
  font-weight: 600;
}

.hg-mono-label {
  fill: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
}

.hg-mono-accent {
  fill: var(--ui-blue, #2a80eb);
  font-family: var(--ui-font-mono);
  font-size: 10px;
  font-weight: 600;
}

.hg-mono-text {
  fill: var(--ui-heading, #1e2433);
  font-family: var(--ui-font-mono);
  font-size: 11px;
  font-weight: 500;
}

.hg-mono-sub {
  fill: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono);
  font-size: 10px;
  font-weight: 500;
}

.hg-ui-sm {
  fill: var(--ui-dark, #4c5161);
  font-family: var(--ui-font-sans);
  font-size: 11px;
  font-weight: 600;
}

.hg-ui-xs {
  fill: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono);
  font-size: 10px;
  font-weight: 500;
}

.hg-white-sm {
  fill: #ffffff;
  font-family: var(--ui-font-sans);
  font-size: 11px;
  font-weight: 600;
}

.hg-white-xs {
  fill: #ffffff;
  font-family: var(--ui-font-mono);
  font-size: 10px;
  font-weight: 650;
}
</style>
