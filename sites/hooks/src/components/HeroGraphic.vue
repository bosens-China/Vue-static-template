<template>
  <div class="hk-hero-graphic" aria-hidden="true">
    <svg
      class="hk-hg-svg"
      viewBox="0 0 460 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="presentation"
    >
      <defs>
        <pattern id="hk-hg-dots" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="1" fill="var(--hk-rule2)" opacity="0.65" />
        </pattern>
        <radialGradient id="hk-hg-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="var(--hk-acc)" stop-opacity="0.16" />
          <stop offset="65%" stop-color="var(--hk-acc)" stop-opacity="0.04" />
          <stop offset="100%" stop-color="var(--hk-acc)" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- Canvas -->
      <rect
        x="1"
        y="1"
        width="458"
        height="318"
        rx="16"
        fill="var(--hk-bg-soft)"
        stroke="var(--hk-rule)"
      />
      <rect x="1" y="1" width="458" height="318" rx="16" fill="url(#hk-hg-dots)" />

      <!-- Ambient center glow -->
      <circle cx="230" cy="160" r="118" fill="url(#hk-hg-glow)" />

      <!-- Subtle orbit rings -->
      <circle
        cx="230"
        cy="160"
        r="76"
        stroke="var(--hk-rule)"
        stroke-width="1"
        stroke-dasharray="3 5"
      />
      <circle cx="230" cy="160" r="116" stroke="var(--hk-rule)" stroke-width="1" opacity="0.55" />

      <!-- Base connector tracks -->
      <g stroke="var(--hk-rule2)" stroke-width="1.5" stroke-linecap="round">
        <path d="M182 142 C156 142, 152 96, 126 76" />
        <path d="M278 142 C304 142, 308 96, 334 76" />
        <path d="M182 178 C156 178, 152 224, 126 244" />
        <path d="M278 178 C304 178, 308 224, 334 244" />
      </g>

      <!-- Emerald signal arcs -->
      <g
        class="hk-hg-arcs"
        stroke="var(--hk-acc)"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-dasharray="5 7"
      >
        <path d="M182 142 C156 142, 152 96, 126 76" />
        <path d="M278 142 C304 142, 308 96, 334 76" />
        <path d="M182 178 C156 178, 152 224, 126 244" />
        <path d="M278 178 C304 178, 308 224, 334 244" />
      </g>

      <!-- Hub anchor dots -->
      <g fill="var(--hk-acc)">
        <circle cx="182" cy="142" r="3" />
        <circle cx="278" cy="142" r="3" />
        <circle cx="182" cy="178" r="3" />
        <circle cx="278" cy="178" r="3" />
      </g>

      <!-- Node 1: Storage (top-left) -->
      <g transform="translate(22, 32)">
        <rect
          width="156"
          height="68"
          rx="11"
          fill="var(--hk-bg-elevated)"
          stroke="var(--hk-rule2)"
        />
        <rect x="12" y="16" width="28" height="28" rx="7" fill="var(--hk-acc-wash)" />
        <g
          transform="translate(18, 22)"
          stroke="var(--hk-acc)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <ellipse cx="8" cy="3.5" rx="5.5" ry="2.2" />
          <path d="M2.5 3.5v4.5c0 1.2 2.46 2.2 5.5 2.2s5.5-1 5.5-2.2V3.5" />
          <path d="M2.5 8v4.5c0 1.2 2.46 2.2 5.5 2.2s5.5-1 5.5-2.2V8" />
        </g>
        <text x="50" y="29" fill="var(--hk-ink)" font-size="13" font-weight="600">Storage</text>
        <text x="50" y="46" fill="var(--hk-ink3)" font-size="10.5" class="hk-hg-mono">
          useLocalStorage
        </text>
        <circle cx="141" cy="16" r="2.5" fill="var(--hk-acc)" />
      </g>

      <!-- Node 2: Timing (top-right) -->
      <g transform="translate(282, 32)">
        <rect
          width="156"
          height="68"
          rx="11"
          fill="var(--hk-bg-elevated)"
          stroke="var(--hk-rule2)"
        />
        <rect x="12" y="16" width="28" height="28" rx="7" fill="var(--hk-acc-wash)" />
        <g
          transform="translate(18, 22)"
          stroke="var(--hk-acc)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="8" cy="8" r="6" />
          <path d="M8 4.8v3.5l2.3 1.5" />
        </g>
        <text x="50" y="29" fill="var(--hk-ink)" font-size="13" font-weight="600">Timing</text>
        <text x="50" y="46" fill="var(--hk-ink3)" font-size="10.5" class="hk-hg-mono">
          useDebounce
        </text>
        <circle cx="141" cy="16" r="2.5" fill="var(--hk-acc)" />
      </g>

      <!-- Node 3: Store (bottom-left) -->
      <g transform="translate(22, 220)">
        <rect
          width="156"
          height="68"
          rx="11"
          fill="var(--hk-bg-elevated)"
          stroke="var(--hk-rule2)"
        />
        <rect x="12" y="16" width="28" height="28" rx="7" fill="var(--hk-acc-wash)" />
        <g
          transform="translate(18, 22)"
          stroke="var(--hk-acc)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M8 2.2 14 5.5 8 8.8 2 5.5 8 2.2Z" />
          <path d="m2 9 6 3.2L14 9" />
          <path d="m2 12.2 6 3.2 6-3.2" />
        </g>
        <text x="50" y="29" fill="var(--hk-ink)" font-size="13" font-weight="600">Store</text>
        <text x="50" y="46" fill="var(--hk-ink3)" font-size="10.5" class="hk-hg-mono">
          defineStore
        </text>
        <circle cx="141" cy="16" r="2.5" fill="var(--hk-acc)" />
      </g>

      <!-- Node 4: DOM Observer (bottom-right) -->
      <g transform="translate(282, 220)">
        <rect
          width="156"
          height="68"
          rx="11"
          fill="var(--hk-bg-elevated)"
          stroke="var(--hk-rule2)"
        />
        <rect x="12" y="16" width="28" height="28" rx="7" fill="var(--hk-acc-wash)" />
        <g
          transform="translate(18, 22)"
          stroke="var(--hk-acc)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M2 5.2V3a1 1 0 0 1 1-1h2.2" />
          <path d="M10.8 2H13a1 1 0 0 1 1 1v2.2" />
          <path d="M14 10.8V13a1 1 0 0 1-1 1h-2.2" />
          <path d="M5.2 14H3a1 1 0 0 1-1-1v-2.2" />
          <circle cx="8" cy="8" r="2.2" />
        </g>
        <text x="50" y="29" fill="var(--hk-ink)" font-size="13" font-weight="600">
          DOM Observer
        </text>
        <text x="50" y="46" fill="var(--hk-ink3)" font-size="10.5" class="hk-hg-mono">
          useResize / View
        </text>
        <circle cx="141" cy="16" r="2.5" fill="var(--hk-acc)" />
      </g>

      <!-- Central Reactive Signal Hub -->
      <g transform="translate(182, 122)">
        <rect
          width="96"
          height="76"
          rx="14"
          fill="var(--hk-bg-elevated)"
          stroke="var(--hk-acc-border)"
          stroke-width="1.5"
        />
        <rect
          x="3"
          y="3"
          width="90"
          height="70"
          rx="11.5"
          stroke="var(--hk-acc)"
          stroke-opacity="0.2"
          stroke-width="1"
        />
        <!-- Center signal emblem -->
        <circle cx="48" cy="27" r="13" fill="var(--hk-acc-wash)" />
        <path
          d="M40.5 22 48 34.5 55.5 22"
          stroke="var(--hk-acc)"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M44 22 48 28.5 52 22"
          stroke="var(--hk-acc)"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          opacity="0.6"
        />
        <text
          x="48"
          y="53"
          text-anchor="middle"
          fill="var(--hk-ink)"
          font-size="11"
          font-weight="600"
          class="hk-hg-mono"
        >
          Signal Hub
        </text>
        <text
          x="48"
          y="66"
          text-anchor="middle"
          fill="var(--hk-acc)"
          font-size="9.5"
          font-weight="600"
          class="hk-hg-mono"
        >
          zero vue dep
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.hk-hero-graphic {
  width: 100%;
  max-width: 460px;
  justify-self: end;
}

.hk-hg-svg {
  display: block;
  width: 100%;
  height: auto;
  font-family: var(--hk-sans);
}

.hk-hg-mono {
  font-family: var(--hk-mono);
}

.hk-hg-arcs {
  opacity: 0.78;
  animation: hk-hg-flow 12s linear infinite;
}

@keyframes hk-hg-flow {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: -48;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hk-hg-arcs {
    animation: none;
  }
}

@media (max-width: 900px) {
  .hk-hero-graphic {
    justify-self: center;
    max-width: 440px;
  }
}
</style>
