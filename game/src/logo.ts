// Inline SVG assets for zero-dependency offline standalone support.

export const logoMarkSvg = `<svg class="brand-logo" viewBox="0 0 48 48" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="2" y="2" width="44" height="44" rx="5" fill="#9e3226"/>
  <rect x="5" y="5" width="38" height="38" rx="3" stroke="#f7efe0" stroke-width="1.2" stroke-opacity="0.72"/>
  <path d="M10 19.5C14.5 18.2 19 15.6 24 12.2C29 15.6 33.5 18.2 38 19.5L36.2 21.8H11.8L10 19.5Z" fill="#f7efe0"/>
  <path d="M13.5 23.4H34.5V37.2H27.8V28.4C27.8 26.5 26.1 25 24 25C21.9 25 20.2 26.5 20.2 28.4V37.2H13.5V23.4Z" fill="#f7efe0"/>
  <path d="M24 25V37.2" stroke="#9e3226" stroke-width="1.4"/>
  <circle cx="22.1" cy="31.3" r="0.95" fill="#9e3226"/>
  <circle cx="25.9" cy="31.3" r="0.95" fill="#9e3226"/>
  <circle cx="33.5" cy="12.5" r="2.1" fill="#e8c882"/>
</svg>`;

export const coverArtSvg = `<svg class="cover-scene" viewBox="0 0 480 500" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="月夜朱墙宫门与内务府入宫名册插画">
  <defs>
    <linearGradient id="skyGrad" x1="240" y1="0" x2="240" y2="390" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1b3330"/>
      <stop offset="58%" stop-color="#2c4a43"/>
      <stop offset="100%" stop-color="#4e6257"/>
    </linearGradient>
    <radialGradient id="moonGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(362 96) rotate(90) scale(96)">
      <stop offset="0%" stop-color="#fbf3dc" stop-opacity="0.45"/>
      <stop offset="55%" stop-color="#f3e5c0" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#f3e5c0" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wallGrad" x1="240" y1="196" x2="240" y2="410" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#9e392d"/>
      <stop offset="100%" stop-color="#7c281f"/>
    </linearGradient>
    <linearGradient id="doorGrad" x1="240" y1="256" x2="240" y2="404" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#7c271e"/>
      <stop offset="100%" stop-color="#5d1a13"/>
    </linearGradient>
    <linearGradient id="roofGrad" x1="240" y1="138" x2="240" y2="196" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#c69d52"/>
      <stop offset="100%" stop-color="#967031"/>
    </linearGradient>
    <linearGradient id="paperGrad" x1="150" y1="330" x2="380" y2="470" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#fcf8ee"/>
      <stop offset="100%" stop-color="#efe6d3"/>
    </linearGradient>
    <filter id="paperShadow" x="95" y="318" width="320" height="175" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#191f1c" flood-opacity="0.22"/>
    </filter>
  </defs>

  <!-- Sky & night clouds -->
  <rect width="480" height="500" fill="url(#skyGrad)"/>
  <circle cx="362" cy="96" r="96" fill="url(#moonGlow)"/>
  <circle cx="362" cy="96" r="34" fill="#fbf4df"/>
  <circle cx="374" cy="88" r="29" fill="#233d38" fill-opacity="0.16"/>

  <!-- Subtle clouds -->
  <path d="M52 108C68 100 88 100 104 108C116 102 134 104 144 112H40C43 110 47 109 52 108Z" fill="#dce5dc" fill-opacity="0.12"/>
  <path d="M276 132C294 123 318 124 334 132C348 126 368 128 378 136H262C266 134 271 133 276 132Z" fill="#dce5dc" fill-opacity="0.14"/>

  <!-- Distant palace silhouette -->
  <path d="M0 310H480V440H0V310Z" fill="#233530"/>
  <path d="M18 310L34 286H118L134 310H18Z" fill="#1b2c28" fill-opacity="0.7"/>
  <path d="M350 310L366 284H452L468 310H350Z" fill="#1b2c28" fill-opacity="0.7"/>

  <!-- Side palace walls -->
  <rect x="0" y="252" width="480" height="156" fill="#8b3026"/>
  <rect x="0" y="244" width="480" height="10" fill="#b48d46"/>
  <rect x="0" y="254" width="480" height="4" fill="#5e1f18"/>

  <!-- Main palace gate tower -->
  <rect x="74" y="196" width="332" height="212" fill="url(#wallGrad)"/>
  <rect x="74" y="196" width="332" height="212" stroke="#682018" stroke-width="2"/>

  <!-- Glazed tile roof -->
  <path d="M40 198C62 186 78 168 94 148H386C402 168 418 186 440 198H40Z" fill="url(#roofGrad)"/>
  <path d="M88 148H392L384 140H96L88 148Z" fill="#d9b56c"/>
  <path d="M40 198H440V207H40V198Z" fill="#3a2c1c"/>
  <!-- Roof ridge lines -->
  <g stroke="#7a5923" stroke-width="1.3" stroke-opacity="0.55">
    <line x1="115" y1="148" x2="96" y2="198"/>
    <line x1="145" y1="148" x2="132" y2="198"/>
    <line x1="175" y1="148" x2="168" y2="198"/>
    <line x1="205" y1="148" x2="202" y2="198"/>
    <line x1="240" y1="148" x2="240" y2="198"/>
    <line x1="275" y1="148" x2="278" y2="198"/>
    <line x1="305" y1="148" x2="312" y2="198"/>
    <line x1="335" y1="148" x2="348" y2="198"/>
    <line x1="365" y1="148" x2="384" y2="198"/>
  </g>
  <!-- Eaves brackets -->
  <rect x="64" y="207" width="352" height="9" fill="#1e3c35"/>
  <rect x="74" y="216" width="332" height="5" fill="#b48d46" fill-opacity="0.75"/>

  <!-- Plaque: 内廷 -->
  <rect x="202" y="226" width="76" height="30" rx="2" fill="#1b3630" stroke="#cfb070" stroke-width="2"/>
  <text x="240" y="246" text-anchor="middle" fill="#edd396" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="15" letter-spacing="6">内廷</text>

  <!-- Gate doorway & double doors -->
  <rect x="132" y="266" width="216" height="142" fill="#47140e"/>
  <rect x="140" y="274" width="99" height="134" fill="url(#doorGrad)" stroke="#47140e" stroke-width="2"/>
  <rect x="241" y="274" width="99" height="134" fill="url(#doorGrad)" stroke="#47140e" stroke-width="2"/>

  <!-- Brass door studs (rows of 4 on each leaf) -->
  <g fill="#c9a45c">
    <circle cx="158" cy="296" r="2.6"/><circle cx="179" cy="296" r="2.6"/><circle cx="200" cy="296" r="2.6"/><circle cx="221" cy="296" r="2.6"/>
    <circle cx="158" cy="318" r="2.6"/><circle cx="179" cy="318" r="2.6"/><circle cx="200" cy="318" r="2.6"/><circle cx="221" cy="318" r="2.6"/>
    <circle cx="158" cy="340" r="2.6"/><circle cx="179" cy="340" r="2.6"/><circle cx="200" cy="340" r="2.6"/><circle cx="221" cy="340" r="2.6"/>
    <circle cx="259" cy="296" r="2.6"/><circle cx="280" cy="296" r="2.6"/><circle cx="301" cy="296" r="2.6"/><circle cx="322" cy="296" r="2.6"/>
    <circle cx="259" cy="318" r="2.6"/><circle cx="280" cy="318" r="2.6"/><circle cx="301" cy="318" r="2.6"/><circle cx="322" cy="318" r="2.6"/>
    <circle cx="259" cy="340" r="2.6"/><circle cx="280" cy="340" r="2.6"/><circle cx="301" cy="340" r="2.6"/><circle cx="322" cy="340" r="2.6"/>
  </g>
  <!-- Door knockers -->
  <circle cx="223" cy="364" r="6" stroke="#d8b56c" stroke-width="2" fill="none"/>
  <circle cx="257" cy="364" r="6" stroke="#d8b56c" stroke-width="2" fill="none"/>

  <!-- Stone steps & courtyard -->
  <rect x="0" y="408" width="480" height="92" fill="#e5dccb"/>
  <rect x="64" y="408" width="352" height="12" fill="#d5cab4"/>
  <rect x="48" y="420" width="384" height="12" fill="#c9bda5"/>
  <line x1="0" y1="408" x2="480" y2="408" stroke="#621f18" stroke-width="2"/>

  <!-- Vertical poetic inscription -->
  <text x="36" y="46" fill="#e6decb" fill-opacity="0.72" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="13" letter-spacing="5" writing-mode="tb">红墙之下，皆是人间。</text>

  <!-- Inner frame border -->
  <rect x="12" y="12" width="456" height="476" stroke="#e4d6b7" stroke-opacity="0.38" stroke-width="1"/>

  <!-- Floating Ledger Slip -->
  <g filter="url(#paperShadow)" transform="rotate(-4.5 255 405)">
    <rect x="118" y="336" width="276" height="136" rx="2" fill="url(#paperGrad)" stroke="#cfc2a8" stroke-width="1.2"/>
    <rect x="125" y="343" width="262" height="122" stroke="#dfd4be" stroke-width="0.8"/>
    <text x="142" y="368" fill="#232c28" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="14" font-weight="600" letter-spacing="3">内务府 · 入宫名册</text>
    <line x1="142" y1="378" x2="370" y2="378" stroke="#d5c8b0" stroke-width="1.2"/>
    <g fill="#6c665a" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="12.5" letter-spacing="1.5">
      <text x="142" y="401">姓名　尚未记下</text>
      <text x="142" y="425">年岁　十四</text>
      <text x="142" y="449">前程　未定</text>
    </g>
    <line x1="142" y1="408" x2="310" y2="408" stroke="#e5dcc9" stroke-width="1"/>
    <line x1="142" y1="432" x2="310" y2="432" stroke="#e5dcc9" stroke-width="1"/>
    <!-- Vermilion seal -->
    <g transform="translate(344 430) rotate(9)">
      <circle cx="0" cy="0" r="24" stroke="#9e3226" stroke-width="1.8" stroke-opacity="0.82" fill="#9e3226" fill-opacity="0.06"/>
      <circle cx="0" cy="0" r="20" stroke="#9e3226" stroke-width="0.7" stroke-opacity="0.5"/>
      <text x="0" y="-4" text-anchor="middle" fill="#9e3226" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="11.5" font-weight="600">待</text>
      <text x="0" y="11" text-anchor="middle" fill="#9e3226" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-size="11.5" font-weight="600">入宫</text>
    </g>
  </g>
</svg>`;
