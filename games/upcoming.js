/* Planned games, listed on the hub as "coming soon".
   When one is built, delete its entry here and give it its own file with a mount(). */
{
  const ic = body => `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const txt = (x, y, s, size = 14) => `<text x="${x}" y="${y}" fill="#fff" stroke="none" font-family="Fredoka,Nunito,sans-serif" font-weight="600" font-size="${size}" text-anchor="middle">${s}</text>`;
  const soon = [
    { id: 'merge', name: 'Merge', glaze: '#c4553a', blurb: 'Slide matching numbers together until they double up.',
      icon: ic(`<rect x="6" y="6" width="24" height="24" rx="5"/><rect x="34" y="6" width="24" height="24" rx="5"/><rect x="6" y="34" width="24" height="24" rx="5"/><rect x="34" y="34" width="24" height="24" rx="5" fill="#fff" fill-opacity=".3"/>${txt(18, 23, 2)}${txt(46, 23, 2)}${txt(18, 51, 4)}${txt(46, 51, 8)}`) },
    { id: 'sweeper', name: 'Sweeper', glaze: '#3f5a73', blurb: 'Clear the field using number clues. Mind the mines.',
      icon: ic(`<circle cx="24" cy="40" r="11" fill="#fff" fill-opacity=".25"/><path d="M24 24v-4M24 56v4M8 40H4M44 40h-4M13 29l-3-3M35 29l3-3M13 51l-3 3M35 51l3 3"/><path d="M46 34V6"/><path d="M46 7l12 6-12 6z" fill="#fff"/>`) },
    { id: 'solitaire', name: 'Solitaire', glaze: '#c8436a', blurb: 'Classic patience. Build the suits up from ace to king.',
      icon: ic(`<rect x="8" y="12" width="28" height="40" rx="5" transform="rotate(-12 22 32)" opacity=".6"/><rect x="26" y="10" width="28" height="40" rx="5" fill="#fff" fill-opacity=".2"/><path d="M40 37c-6-4-8-7-8-10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-2 6-8 10z" fill="#fff" stroke="none"/>`) },
    { id: 'picture-cross', name: 'Picture Cross', glaze: '#4f7a2a', blurb: 'Shade cells from row and column clues to reveal a picture.',
      icon: ic(`<rect x="18" y="18" width="40" height="40" rx="5"/>${[[0,1],[0,2],[1,0],[1,1],[1,2],[1,3],[2,1],[2,2],[3,1],[3,2]].map(([r, c]) => `<rect x="${21 + c * 9}" y="${21 + r * 9}" width="7" height="7" rx="1.5" fill="#fff" stroke="none"/>`).join('')}${txt(9, 29, 2, 11)}${txt(9, 47, 2, 11)}${txt(31, 13, 1, 11)}${txt(49, 13, 3, 11)}`) },
    { id: 'words', name: 'Words', glaze: '#9a5a12', blurb: 'Quick word puzzles: anagrams, ladders and hidden words.',
      icon: ic(`<rect x="4" y="22" width="18" height="20" rx="4" fill="#fff" fill-opacity=".2"/><rect x="23" y="16" width="18" height="20" rx="4" fill="#fff" fill-opacity=".2"/><rect x="42" y="22" width="18" height="20" rx="4" fill="#fff" fill-opacity=".2"/>${txt(13, 37, 'W')}${txt(32, 31, 'O')}${txt(51, 37, 'R')}`) }
  ];
  soon.forEach(g => Hub.register(g));
}
