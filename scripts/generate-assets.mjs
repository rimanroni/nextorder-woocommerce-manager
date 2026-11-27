import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const out = path.resolve('assets');
const publicDir = path.resolve('public');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

// The NextOrder mark: a shopping bag with a check, in the ShopFlow visual language.
const mark = (stroke, width = 8) => `
  <path d="M30 47h60l-5 51H35L30 47Z" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>
  <path d="M48 47V37a12 12 0 0 1 24 0v10" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>
  <path d="m50 73 8 8 15-18" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>
`;

const grad = `
  <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#6FD5F8"/>
    <stop offset="55%" stop-color="#29A9E8"/>
    <stop offset="100%" stop-color="#1B75C2"/>
  </linearGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0.3" y2="1">
    <stop offset="0%" stop-color="#EEF9FF"/>
    <stop offset="45%" stop-color="#B7F3FE"/>
    <stop offset="100%" stop-color="#DFF4FF"/>
  </linearGradient>
`;

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${grad}${body}</svg>`;
const save = (name, source, w, h) => {
  const png = new Resvg(source, { fitTo: { mode: 'width', value: w }, background: undefined }).render().asPng();
  fs.writeFileSync(path.join(out, name), png);
  console.log(`wrote ${name} (${w}x${h})`);
};

const savePublic = (name, source, w, h) => {
  const png = new Resvg(source, { fitTo: { mode: 'width', value: w }, background: undefined }).render().asPng();
  fs.writeFileSync(path.join(publicDir, name), png);
  console.log(`wrote public/${name} (${w}x${h})`);
};

// App icon — premium rounded tile, glossy cyan-blue gradient, white bag+check.
save('icon.png', svg(1024, 1024, `
  <defs>${grad}</defs>
  <rect x="0" y="0" width="1024" height="1024" rx="226" fill="url(#g)"/>
  <path d="M0 226C0 101 101 0 226 0h572C923 0 1024 101 1024 226v90C820 250 420 120 0 360V226Z" fill="#fff" opacity="0.12"/>
  <circle cx="840" cy="190" r="180" fill="#fff" opacity="0.07"/>
  <g transform="translate(212 212) scale(5)">${mark('#ffffff', 7)}</g>
`), 1024, 1024);

// Android adaptive foreground — symbol only, transparent safe area.
save('android-icon-foreground.png', svg(1080, 1080, `
  <defs>${grad}</defs>
  <g transform="translate(300 300) scale(4)">${mark('url(#g)', 7)}</g>
`), 1080, 1080);

// Android adaptive background — solid soft cyan.
save('android-icon-background.png', svg(1080, 1080, `<rect width="1080" height="1080" fill="#E6F4FE"/>`), 1080, 1080);

// Themed monochrome — white symbol on transparent.
save('android-icon-monochrome.png', svg(1080, 1080, `<g transform="translate(300 300) scale(4)">${mark('#ffffff', 7)}</g>`), 1080, 1080);

// Splash — gradient field with centered mark + wordmark.
save('splash.png', svg(1242, 2436, `
  <defs>${grad}</defs>
  <rect width="1242" height="2436" fill="url(#sky)"/>
  <circle cx="621" cy="1050" r="360" fill="#fff" opacity="0.35"/>
  <g transform="translate(471 900) scale(2.5)">${mark('url(#g)', 6)}</g>
  <text x="621" y="1215" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="86" font-weight="700" fill="#052733">NextOrder</text>
  <text x="621" y="1270" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="400" fill="#5A6B75">Run your store, right from your pocket.</text>
  <g transform="translate(561 2200) scale(1)">
    <circle cx="20" cy="20" r="12" fill="#29A9E8"/>
    <circle cx="60" cy="20" r="12" fill="#57C7F5" opacity="0.7"/>
    <circle cx="100" cy="20" r="12" fill="#29A9E8" opacity="0.45"/>
  </g>
`), 1242, 2436);

// Favicon + notification icon.
save('favicon.png', svg(96, 96, `<defs>${grad}</defs><rect width="96" height="96" rx="24" fill="url(#g)"/><g transform="translate(8 8) scale(0.67)">${mark('#ffffff', 8)}</g>`), 96, 96);
save('notification-icon.png', svg(96, 96, `<g transform="translate(-2 -2) scale(0.84)">${mark('#ffffff', 9)}</g>`), 96, 96);

// PWA / web install icons — same NextOrder mark, tuned for each launcher size.
savePublic('icon-192.png', svg(192, 192, `
  <rect width="192" height="192" rx="42" fill="url(#g)"/>
  <path d="M0 42C0 19 19 0 42 0h108c23 0 42 19 42 42v17C137 47 79 23 0 68V42Z" fill="#fff" opacity="0.12"/>
  <g transform="translate(39.75 39.75) scale(0.9375)">${mark('#ffffff', 7)}</g>
`), 192, 192);
savePublic('icon-512.png', svg(512, 512, `
  <rect width="512" height="512" rx="113" fill="url(#g)"/>
  <path d="M0 113C0 50 50 0 113 0h286c63 0 113 50 113 113v45C410 125 112 60 0 181v-68Z" fill="#fff" opacity="0.12"/>
  <circle cx="420" cy="95" r="90" fill="#fff" opacity="0.07"/>
  <g transform="translate(106 106) scale(2.5)">${mark('#ffffff', 7)}</g>
`), 512, 512);
savePublic('icon-maskable-512.png', svg(512, 512, `
  <rect width="512" height="512" fill="url(#g)"/>
  <circle cx="256" cy="256" r="150" fill="#fff" opacity="0.1"/>
  <g transform="translate(124 124) scale(2.2)">${mark('#ffffff', 7)}</g>
`), 512, 512);
savePublic('apple-touch-icon.png', svg(180, 180, `
  <rect width="180" height="180" rx="40" fill="url(#g)"/>
  <g transform="translate(37.27 37.27) scale(0.8789)">${mark('#ffffff', 7)}</g>
`), 180, 180);
