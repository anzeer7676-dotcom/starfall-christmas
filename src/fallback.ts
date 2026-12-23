import type { SceneId } from './core/types';

const christmasTree = `
  <g transform="translate(300 310)">
    <polygon points="0,-160 -95,10 95,10" fill="#0d6a4d"/>
    <polygon points="0,-105 -112,65 112,65" fill="#0b5942"/>
    <polygon points="0,-50 -128,135 128,135" fill="#084a39"/>
    <polygon points="0,-163 -25,-105 0,-120 25,-105" fill="#ffd36c"/>
    <g fill="#e83d4d">
      <circle cx="-58" cy="26" r="8"/><circle cx="68" cy="86" r="9"/><circle cx="-82" cy="104" r="7"/>
    </g>
    <g fill="#ffd36c">
      <circle cx="-8" cy="52" r="6"/><circle cx="48" cy="3" r="5"/><circle cx="20" cy="118" r="6"/>
    </g>
    <rect x="-54" y="134" width="108" height="14" rx="4" fill="#7a3f2e"/>
  </g>`;

const gift = (x: number, y: number, color: string, scale = 1): string => `
  <g transform="translate(${x} ${y}) scale(${scale})">
    <rect x="-24" y="-26" width="48" height="44" rx="3" fill="${color}"/>
    <rect x="-5" y="-28" width="10" height="48" fill="#ffe3a2"/>
    <rect x="-26" y="-8" width="52" height="9" fill="#ffe3a2"/>
    <circle cx="-8" cy="-31" r="8" fill="#ffd36c"/><circle cx="8" cy="-31" r="8" fill="#ffd36c"/>
  </g>`;

export function fallbackMarkup(sceneId: SceneId): string {
  if (sceneId === 'aurora') {
    return `<svg viewBox="0 0 600 500" role="img" aria-label="极光下的圣诞树、礼物和冰湖">
      <defs>
        <linearGradient id="fb-sky-a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#07142c"/><stop offset="1" stop-color="#040815"/></linearGradient>
        <linearGradient id="fb-aurora-a" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#56e2be"/><stop offset=".5" stop-color="#8771ff"/><stop offset="1" stop-color="#5d98ff"/></linearGradient>
      </defs>
      <rect width="600" height="500" fill="url(#fb-sky-a)"/>
      <path d="M-20 180 C120 40 220 230 370 100 C450 35 540 110 630 45 L630 180 C510 220 420 130 330 210 C190 320 80 150 -20 250Z" fill="url(#fb-aurora-a)" opacity=".52"/>
      <path d="M0 330 L100 240 180 305 280 205 365 300 470 225 600 325 600 380 0 380Z" fill="#0a1d35"/>
      <rect y="330" width="600" height="170" fill="#0b1c31" opacity=".85"/>
      ${christmasTree}
      ${gift(200, 405, '#b52c3c', 1)}${gift(420, 410, '#1e7b5e', .9)}
      <g fill="none" stroke="#ffd276" stroke-width="3" opacity=".6"><ellipse cx="300" cy="450" rx="170" ry="31"/><ellipse cx="300" cy="450" rx="110" ry="20"/></g>
    </svg>`;
  }
  if (sceneId === 'cabin') {
    return `<svg viewBox="0 0 600 500" role="img" aria-label="雪夜里的圣诞木屋、花环、雪人和圣诞树">
      <defs><linearGradient id="fb-sky-c" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0a1b34"/><stop offset="1" stop-color="#070d19"/></linearGradient></defs>
      <rect width="600" height="500" fill="url(#fb-sky-c)"/>
      <circle cx="470" cy="90" r="34" fill="#edf3e9"/><circle cx="470" cy="90" r="72" fill="#9bbaff" opacity=".13"/>
      <path d="M0 410 Q160 350 300 398 T600 380 L600 500 0 500Z" fill="#d5e4ef"/>
      <g transform="translate(300 175)">
        <rect x="-105" y="85" width="210" height="140" fill="#4d2d23"/>
        <polygon points="-125,85 0,-15 125,85" fill="#2c1b19"/>
        <polygon points="-127,78 0,-22 127,78 115,96 0,5 -115,96" fill="#edf5fb"/>
        <rect x="-22" y="126" width="48" height="99" fill="#711f28"/>
        <circle cx="2" cy="145" r="24" fill="none" stroke="#13704e" stroke-width="13"/>
        <circle cx="2" cy="121" r="8" fill="#db3040"/>
        <rect x="-78" y="125" width="38" height="43" fill="#ffcb78"/><rect x="43" y="125" width="38" height="43" fill="#ffcb78"/>
        <rect x="-78" y="144" width="38" height="5" fill="#44251f"/><rect x="43" y="144" width="38" height="5" fill="#44251f"/>
      </g>
      <g transform="translate(132 365) scale(.85)">
        <circle cx="0" cy="65" r="34" fill="#f3f8fb"/><circle cx="0" cy="23" r="24" fill="#f3f8fb"/><circle cx="0" cy="-8" r="18" fill="#f3f8fb"/>
        <rect x="-18" y="-23" width="36" height="8" fill="#15161c"/><rect x="-12" y="-48" width="24" height="26" fill="#15161c"/>
        <path d="M-15 10 Q0 22 15 10" fill="none" stroke="#c22b3a" stroke-width="8"/>
      </g>
      <g transform="translate(475 260) scale(.88)">${christmasTree.replace('<g transform="translate(300 310)">', '<g>').replace('</g>', '</g>')}</g>
      ${gift(390, 440, '#b62a3b', .72)}${gift(525, 438, '#1e7a5f', .68)}
    </svg>`;
  }
  if (sceneId === 'globe') {
    return `<svg viewBox="0 0 600 500" role="img" aria-label="水晶圣诞球里的圣诞树、木屋、雪橇和礼物">
      <defs>
        <radialGradient id="fb-bg-g" cx=".5" cy=".45" r=".7"><stop stop-color="#3b1e39"/><stop offset=".55" stop-color="#11121e"/><stop offset="1" stop-color="#030307"/></radialGradient>
        <radialGradient id="fb-ball-g" cx=".36" cy=".28" r=".75"><stop stop-color="#e7f7ff" stop-opacity=".44"/><stop offset=".5" stop-color="#bfdcf8" stop-opacity=".08"/><stop offset="1" stop-color="#9fb6e5" stop-opacity=".24"/></radialGradient>
      </defs>
      <rect width="600" height="500" fill="url(#fb-bg-g)"/>
      <g fill="#edb55f" opacity=".25"><circle cx="74" cy="128" r="18"/><circle cx="526" cy="98" r="12"/><circle cx="530" cy="290" r="20"/><circle cx="84" cy="352" r="11"/></g>
      <circle cx="300" cy="205" r="158" fill="url(#fb-ball-g)" stroke="#d6e9ff" stroke-opacity=".36" stroke-width="5"/>
      <path d="M160 312 Q300 378 440 312 L421 404 Q300 442 179 404Z" fill="#17151f"/>
      <rect x="203" y="371" width="194" height="52" rx="11" fill="#17151f" stroke="#d4a54c" stroke-width="4"/>
      <text x="300" y="404" text-anchor="middle" fill="#edc873" font-family="Georgia, serif" font-size="19" letter-spacing="3">MERRY CHRISTMAS</text>
      <ellipse cx="300" cy="324" rx="118" ry="22" fill="#eaf4fb"/>
      <g transform="translate(255 190) scale(.56)">${christmasTree.replace('<g transform="translate(300 310)">', '<g>').replace('</g>', '</g>')}</g>
      <g transform="translate(358 260)">
        <rect x="-29" y="-2" width="58" height="40" fill="#6b3b28"/><polygon points="-36,-2 0,-32 36,-2" fill="#a52a34"/>
        <rect x="9" y="10" width="12" height="13" fill="#ffd17a"/><circle cx="-29" cy="51" r="12" fill="#bd2938"/>
      </g>
      ${gift(282, 310, '#b72838', .58)}${gift(344, 330, '#1e7a5e', .52)}
      <g fill="#ecf7ff" opacity=".78"><circle cx="225" cy="134" r="4"/><circle cx="354" cy="107" r="5"/><circle cx="389" cy="170" r="3"/><circle cx="190" cy="232" r="4"/><circle cx="311" cy="86" r="3"/></g>
      <path d="M214 112 Q243 79 281 85" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".52"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 600 500" role="img" aria-label="星屑圣诞树、顶星和礼物">
    <defs><radialGradient id="fb-bg-t" cx=".5" cy=".5" r=".72"><stop stop-color="#14314b"/><stop offset=".58" stop-color="#071425"/><stop offset="1" stop-color="#02040b"/></radialGradient></defs>
    <rect width="600" height="500" fill="url(#fb-bg-t)"/>
    <g fill="#fff4d0" opacity=".72"><circle cx="75" cy="90" r="2"/><circle cx="145" cy="56" r="3"/><circle cx="505" cy="95" r="2.5"/><circle cx="472" cy="48" r="1.8"/><circle cx="536" cy="188" r="2"/><circle cx="62" cy="213" r="2"/></g>
    <ellipse cx="300" cy="425" rx="223" ry="48" fill="#26425e" opacity=".45"/>
    ${christmasTree}${gift(190, 430, '#b62639', 1.1)}${gift(420, 432, '#1d7b5e', 1.05)}${gift(474, 442, '#c79535', .75)}
    <g fill="#ffd36c"><circle cx="300" cy="98" r="9"/><path d="M300 78 L308 94 326 96 312 108 316 126 300 116 284 126 288 108 274 96 292 94Z"/></g>
  </svg>`;
}
