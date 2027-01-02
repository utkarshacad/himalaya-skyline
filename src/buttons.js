// The cut-paper buttons (owner's pick for the painted look; in the game since 2 Jan 2027). Every button is a small print: flat shapes
// (.f indigo, .a copper, .w pale) under one ink line (.l) on a disc of cut paper. Parts that move carry a name (m-...): one small
// movement each, when the button is pressed (css/buttons.css). Also used by the trek films, so nothing here knows the game.
//   <button class="rb" data-ic="map">  is dressed when this file loads; later ones with Paper.dress(button, name)
//   Paper.pill(button, 'Dive in', true)   a paper strip with words; true: the copper one with the little mountains
const Paper = (() => {
  const DISC = `M32 3.500c9 .200 17 3.600 22 10.500 4.700 6 7 13 6.200 20.500-.8 8-4.600 15-11 19.800C43 59 36 61 28.500 60 20.500 59 13.500 55.500 9 49 4.500 42.800 2.800 35.500 4 28
        5.200 20 9 13.300 15.500 8.700 20.500 5.200 26 3.400 32 3.500Z`;
  const PILL = 'M8 6c50-4 110-3 160 0 5 15 4 31 0 46-50 4-110 4-160 0C3 37 4 21 8 6Z', STRIP = 'M5 6C80 2 150 5 210 4s130-2 185 1c4 28 3 60 0 90-70 4-130 1-195 3S70 99 6 95C1 66 2 36 5 6Z';
  const ICON = {
    treks: `<path class="f" d="M4 40 17 20l6 8 5-6 16 18Z"/><path class="w" d="m17 20-4.6 7 3.4-1 2 3 2-3.400Z"/><path class="l" d="M4 40 17 20l6 8 5-6 16 18"/><g class="m-flag">
      <path class="a" d="M29 7c5-3 7 2 13-1-2 3-2 5 0 8-6 3-8-2-13 1Z"/></g><path class="l" d="M29 5v17"/><path class="l m-trail" d="M9 44c7-5 12 1 19-3s8-2 11-1"/>`,
    sound: `<g class="m-bell"><path class="a" d="M24 11c-8 0-9 7-9.500 14-.3 4-1.500 6-3.500 8h26c-2-2-3.200-4-3.500-8C33 18 32 11 24 11Z"/>
      <path class="l" d="M24 11c-8 0-9 7-9.500 14-.3 4-1.500 6-3.500 8h26c-2-2-3.200-4-3.500-8C33 18 32 11 24 11ZM24 6v5M15.500 27c5 1.500 12 1.500 17 0"/>
      <circle class="k m-clap" cx="24" cy="37" r="2.600"/></g><path class="l m-ring" d="M7 17c-3 4-3 9-1 13M41 17c3 4 3 9 1 13"/><path class="l m-mute" d="M8 41 40 8"/>`,
    sky: `<clipPath id="hz-UID"><path d="M0 0h48v31L36 24l-7 6-9-10L0 34Z"/></clipPath><g clip-path="url(#hz-UID)"><g class="m-orb"><circle class="a" cx="26" cy="14" r="8"/>
      <path class="w" d="M29 59a8 8 0 1 0 2 13 9 9 0 0 1-2-13Z"/></g></g><path class="f" d="M3 40V33L20 20l9 10 7-6 9 7v9Z"/><path class="l" d="M3 33 20 20l9 10 7-6 9 7"/>`,
    map: `<g class="m-p1"><path class="w" d="M6 13l12-4v26L6 39Z"/><path class="l" d="M6 13l12-4v26L6 39Z"/></g><g class="m-p2"><path class="f" d="M18 9l12 4v26l-12-4Z"/>
      <path class="l" d="M18 9l12 4v26l-12-4Z"/></g><g class="m-p3"><path class="w" d="M30 13l12-4v26l-12 4Z"/><path class="l" d="M30 13l12-4v26l-12 4Z"/></g>
      <path class="l m-trail c" d="M10 31c5-9 9 2 14-6s7-3 13-9"/>`,
    compass: `<circle class="w" cx="24" cy="24" r="17"/><circle class="l" cx="24" cy="24" r="17"/><path class="l" d="M24 7v3M24 38v3M7 24h3M38 24h3"/><g id="rose-needle">
      <path class="a" d="M24 11l4.500 13h-9Z"/><path class="f" d="M24 37l-4.500-13h9Z"/><circle class="k" cx="24" cy="24" r="1.800"/></g>`,
    layers: `<g class="m-s3"><path class="f" d="M24 25 42 33 24 42 6 33Z"/><path class="l" d="M24 25 42 33 24 42 6 33Z"/></g><g class="m-s2">
      <path class="a" d="M24 16 42 24.500 24 33 6 24.500Z"/><path class="l" d="M24 16 42 24.500 24 33 6 24.500Z"/></g><g class="m-s1">
      <path class="w" d="M24 7 42 15.500 24 24 6 15.500Z"/><path class="l" d="M24 7 42 15.500 24 24 6 15.500ZM16 15.500c4-3 5 1 8-1s5 0 8 1"/></g>`,
    frame: `<path class="l" d="M1 33 6 27l5 4M37 27l4-3 6 9"/><g class="m-hold"><path class="w" d="M12 6c8-1 16-1 24 0 1 11 1 25 0 36-8 1-16 1-24 0-1-11-1-25 0-36Z"/>
      <path class="f" d="M11.500 30 20 17l6 8 4-4 6.500 7v9h-25Z"/><path class="l c" d="M11.500 30 20 17l6 8 4-4 6.500 7"/>
      <path class="l" d="M12 6c8-1 16-1 24 0 1 11 1 25 0 36-8 1-16 1-24 0-1-11-1-25 0-36ZM22 39.500h4"/></g>`,
    photo: `<path class="f" d="M5 16c4-1 7 0 10-1l3-6c4-1 8-1 12 0l3 6c3 1 6 0 10 1 1 8 1 15 0 23-12 1-26 1-38 0-1-8-1-15 0-23Z"/>
      <path class="l" d="M5 16c4-1 7 0 10-1l3-6c4-1 8-1 12 0l3 6c3 1 6 0 10 1 1 8 1 15 0 23-12 1-26 1-38 0-1-8-1-15 0-23Z"/><circle class="w" cx="24" cy="26" r="9"/>
      <circle class="l" cx="24" cy="26" r="9"/><g class="m-lens"><circle class="a" cx="24" cy="26" r="5"/></g><circle class="w" cx="38" cy="20.500" r="1.600"/>`,
    quiz: `<path class="l" d="M24 3v5"/><g class="m-lamp"><path class="a" d="M16 11h16c5 5 5 19 0 25H16c-5-6-5-20 0-25Z"/>
      <path class="l" d="M16 11h16c5 5 5 19 0 25H16c-5-6-5-20 0-25ZM15 8h18v3H15ZM17 36h14v3H17ZM24 39v6"/><path class="l qm" d="M20 20c0-6 9-5 8 0-.500 3-4 3-4 6.500"/>
      <circle class="q2" cx="24" cy="31" r="1.700"/></g>`,
    fly: `<g class="m-wing"><path class="w" d="M5 22 43 8 31 40 22 29Z"/><path class="a" d="M43 8 22 29l-3 11-2-14Z"/><path class="l" d="M5 22 43 8 31 40 22 29l-3 11-2-14ZM43 8 17 26"/></g>`,
    up: `<g class="m-soar"><path class="f" d="M29.500 18C31 12 29.500 6.500 25 2.500c-3 4.500-4 9-3.500 14Z"/>
      <path class="l" d="M29.500 18C31 12 29.500 6.500 25 2.500c-3 4.500-4 9-3.500 14Z"/>
      <path class="a" d="M45.500 13.500c-2.700-.300-3.300-3.900-7.300-4-4-.100-5.700 3.300-8.200 7L15 32 3 36.500l4.500 1.500L5 42.500c5 .300 9-1 13-3.500 9.500-.500 17.500-6
        20.500-14.500 1-3 1.200-5.500 2.500-8 .900-1.600 2.500-2.200 4.500-3Z"/>
      <path class="l" d="M45.500 13.500c-2.700-.300-3.300-3.900-7.300-4-4-.100-5.700 3.300-8.200 7L15 32 3 36.500l4.500 1.500L5 42.500c5 .300 9-1 13-3.500 9.500-.500 17.500-6
        20.500-14.500 1-3 1.200-5.500 2.500-8 .900-1.600 2.500-2.200 4.500-3Z"/>
      <path class="a" d="M31.500 21C27 13.500 17 9.500 3.500 9.500c1.300 1.500 2.500 2.700 4 3.700l-2.500.600c1.500 1.800 3 3 5 4l-2 .900c2 2 4 3.200 6.300 3.900l-1.600 1.200c4.500
        4.700 11.300 6.200 16.300 4 2.700-1.200 3.800-4 2.500-6.800Z"/>
      <path class="l" d="M31.500 21C27 13.500 17 9.500 3.500 9.500c1.300 1.500 2.500 2.700 4 3.700l-2.500.600c1.500 1.800 3 3 5 4l-2 .900c2 2 4 3.200 6.300 3.900l-1.600 1.200c4.500
        4.700 11.300 6.200 16.300 4 2.700-1.200 3.800-4 2.500-6.800Z"/><circle class="k" cx="38.500" cy="13.700" r="1.400"/></g>`,
    plus: `<g class="m-turn"><path class="l b" d="M24 11c-.6 9 .6 17 0 26M11 24c9 .600 17-.6 26 0"/></g>`,
    minus: `<g class="m-turn"><path class="l b" d="M11 24c9 .600 17-.6 26 0"/></g>`,
    back: `<g class="m-left"><path class="l b" d="M30 11c-4 4-8 9-12 13 4 4 8 9 12 13"/></g><path class="l m-gust" d="M42 18c-4-3-6 2-10-1M43 30c-4-3-6 2-10-1"/>`,
    next: `<g class="m-right"><path class="l b" d="M18 11c4 4 8 9 12 13-4 4-8 9-12 13"/></g><path class="l m-gust" d="M6 18c4-3 6 2 10-1M5 30c4-3 6 2 10-1"/>`,
    list: `<path class="f" d="M5 26 17 9l7 9 5-6 14 14Z"/><path class="w" d="m17 9-4.600 6.500 3.400-.800 2 2.800 2.400-3Z"/><path class="l" d="M5 26 17 9l7 9 5-6 14 14"/>
      <path class="l c" d="M8 33.500c7-.800 14 .600 21 0"/><path class="l" d="M8 41c10-.800 21 .600 31 0"/>`,
    scope: `<path class="l" d="M24 27 16 43M26 27l7 16M25 27v12"/><g transform="rotate(-22 24 20)"><path class="a" d="M5 17.500h9v8H5Z"/><path class="w" d="M14 15.500h13v12H14Z"/>
      <path class="f" d="M27 13c6-.500 11-1 16-1.500v20c-5-.500-10-1-16-1.500Z"/>
      <path class="l" d="M5 17.500h9v8H5ZM14 15.500h13v12H14ZM27 13c6-.500 11-1 16-1.500v20c-5-.500-10-1-16-1.500Z"/></g>`,
    mini: `<circle class="w" cx="24" cy="24" r="17"/><path class="a" d="M24 25 14.500 10.200C20 6.300 28 6.300 33.500 10.200Z"/><path class="l c" d="M9 29c6-4 9 3 15 1s8-4 15-1"/>
      <circle class="l" cx="24" cy="24" r="17"/><path class="l" d="M24 25 14.500 10.200M24 25l9.500-14.800"/><circle class="k" cx="24" cy="25" r="2.600"/>`,
    more: `<path class="l" d="M3 20Q24 33 45 20"/><circle class="w" cx="10" cy="23.500" r="5"/><circle class="a" cx="24" cy="26.500" r="5"/><circle class="w" cx="38" cy="23.500" r="5"/>
      <circle class="l" cx="10" cy="23.500" r="5"/><circle class="l" cx="24" cy="26.500" r="5"/><circle class="l" cx="38" cy="23.500" r="5"/>`,
    play: `<g class="m-go"><path class="a" d="M16 10c8 4 15 8 22 14-7 6-14 10-22 14-1-9-1-19 0-28Z"/><path class="l" d="M16 10c8 4 15 8 22 14-7 6-14 10-22 14-1-9-1-19 0-28Z"/></g>
      <g class="m-rest"><path class="a" d="M13 11c3-.500 5-.500 8 0 .500 9 .500 17 0 26-3 .500-5 .500-8 0-.500-9-.500-17 0-26ZM27 11c3-.500 5-.500 8 0 .500 9 .500 17 0 26-3 .500-5
        .500-8 0-.500-9-.500-17 0-26Z"/><path class="l" d="M13 11c3-.500 5-.500 8 0 .500 9 .500 17 0 26-3 .500-5 .500-8 0-.500-9-.500-17 0-26ZM27 11c3-.500 5-.500 8 0 .500 9 .500 17 0
        26-3 .500-5 .500-8 0-.500-9-.500-17 0-26Z"/></g>`,
    aim: `<circle class="l" cx="24" cy="24" r="14"/><circle class="a" cx="24" cy="24" r="5"/><path class="l" d="M24 4v8M24 36v8M4 24h8M36 24h8"/>`,
    share: `<path class="w" d="M10 22c-1 6-1 13 0 19 9 1 19 1 28 0 1-6 1-13 0-19Z"/><path class="l" d="M16 22h-6c-1 6-1 13 0 19 9 1 19 1 28 0 1-6 1-13 0-19h-6"/>
      <path class="l c" d="M24 31V7M15 15c3-2 6-5 9-9 3 4 6 7 9 9"/>`,
    close: `<path class="l b" d="M13 13c7 7 15 14 22 22M35 12c-8 8-15 15-23 23"/>`,
    ridge: `<path class="f" d="M4 36 16 19l8 9 7-8 13 16Z"/><path class="l c" d="M4 36 16 19l8 9 7-8 13 16"/><path class="l m-off" d="M8 41 40 8"/>`,
    lock: `<path class="l m-open" d="M16 22v-7c0-9 13-10 15.500-3"/><path class="l m-shut" d="M16 22v-7c0-9.500 16-9.500 16 0v7"/>
      <path class="a" d="M11 22c9-1 17-1 26 0 .700 6 .700 12 0 18-9 1-17 1-26 0-.700-6-.700-12 0-18Z"/>
      <path class="l" d="M11 22c9-1 17-1 26 0 .700 6 .700 12 0 18-9 1-17 1-26 0-.700-6-.700-12 0-18ZM24 29v5"/>`,
    tune: `<path class="l" d="M7 16h34M7 32h34"/><circle class="a" cx="31" cy="16" r="5"/><circle class="w" cx="17" cy="32" r="5"/><circle class="l" cx="31" cy="16" r="5"/>
      <circle class="l" cx="17" cy="32" r="5"/>`,
  };
  const BIRD = `<svg class="cut bird" viewBox="0 0 80 60"><g class="w2"><path class="far" d="M29 31C29 20 34 9 47 2c0 4 1 6-1 9 2 2 0 5-2 7 2 3 1 5-1 7 1 3 1 5-1 8Z"/></g>
      <path class="bo" d="M8 27c2-4 7-4 10-1 5 4 10 4 17 3 13-3 26-1 41 5-8 1-13 5-23 7-13 2-22-1-28-7-4-3-8-2-12-3-4 0-6-2-5-4Z"/>
      <path class="belly" d="M27 36c8 5 18 5 28 3-4 2-7 2-10 3-9 0-14-3-18-6Z"/><path class="hood" d="M14 23.700c5 1 7 6 14 6.600l-4 3.600c-4-2-6-3-10-4Z"/>
      <path class="bill" d="M8.500 26.500 1.500 30l8 1.200Z"/><path class="brow" d="M11.500 24.200c1.800 1 2.800 2.600 3 4.600M15.800 24.600c1.700 1.200 2.600 2.600 2.900 4.400"/>
      <g class="w1"><path class="wing" d="M35 32C36 20 43 8 61 1c-1 4 0 6-3 9 3 1 1 5-2 7 3 2 1 5-1 6 2 3 1 7-2 9-5 4-14 4-18 0Z"/>
      <path class="tip" d="M47 11C51 6 55 3 61 1c-1 4 0 6-3 9 3 1 1 5-2 7 3 2 1 5-1 6-1-5-4-9-8-12Z"/><path class="vein" d="M40 28c3-7 6-11 11-14M45 30c2-5 4-7 8-10"/></g></svg>`;
  let uid = 0;                                            // clip paths need their own names
  const sheet = (d, box, extra = '') => `<svg class="cut sheet" viewBox="0 0 ${box}" preserveAspectRatio="none" aria-hidden="true">`
    + `<path class="sh" d="${d}" transform="translate(1.5 2.5)"/><path class="bd" d="${d}"/>${extra}</svg>`;
  const face = (name) => `<svg class="cut" viewBox="0 0 64 64" aria-hidden="true">`
    + `<path class="sh" d="${DISC}" transform="translate(1.5 2.2)"/><path class="bd" d="${DISC}"/><g transform="translate(11.84 11.84) scale(.84)">${ICON[name].replaceAll('UID', ++uid)}</g></svg>`;
  const strip = () => sheet(STRIP, '400 100');
  function dress(b, name) { b.innerHTML = face(name); return b; }
  function pill(b, text, copper) {
    const id = `pill-${++uid}`;
    const hills = copper ? `<clipPath id="${id}"><path d="${PILL}"/></clipPath><g clip-path="url(#${id})">`
      + `<path class="rg" d="M0 58V46l22-14 14 9 24-20 20 19 14-8 24 16 22-18 36 22v8Z"/>`
      + `<path class="mi" d="M-20 50c30-12 50 2 80-5s60-9 80 0 40 2 60-2v20H-20Z"/></g>` : '';
    b.innerHTML = sheet(PILL, '176 58', hills) + '<span></span>'; b.lastChild.textContent = text;
    b.classList.add('paper-pill'); b.classList.toggle('copper', !!copper); return b;
  }
  for (const b of document.querySelectorAll('[data-ic]')) dress(b, b.dataset.ic);
  // the small movement of a pressed button. Capture: many buttons keep their click to themselves
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.rb'); if (!b) return;
    b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
    clearTimeout(b.goT); b.goT = setTimeout(() => b.classList.remove('go'), 1450);
  }, true);
  return { face, dress, pill, strip, BIRD };
})();
