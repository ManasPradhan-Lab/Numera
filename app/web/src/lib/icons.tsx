// Line icons used across screens (16px, stroke = currentColor). Add new ones here only.
const P: Record<string, string> = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', doc: 'M6 3h9l4 4v14H6zM9 10h7M9 14h7M9 18h4',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z', plus: 'M12 5v14M5 12h14',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', build: 'M3 21h18M5 21V10l7-6 7 6v11M9 21v-6h6v6',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', down: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  menu: 'M4 6h16M4 12h16M4 18h16', search: 'M20 20l-4-4M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
  help: 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2 2 0 0 0 4 0',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.3-1.3L17 5l-3-1-1 2h-2L10 4 7 5l.3 2L6 8.3 4 8 3 11l2 1v0l-2 1 1 3 2-.2 1.3 1.3L7 19l3 1 1-2h2l1 2 3-1-.3-2 1.3-1.3 2 .3 1-3z',
};
export const Icon = ({ k }: { k: string }) => <svg className="i" viewBox="0 0 24 24"><path d={P[k] || P.doc} /></svg>;
