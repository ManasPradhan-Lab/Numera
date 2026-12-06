// Numera web app entry. Global styles load once here: theme.css (fonts, colours, sizes) first.
import './styles/theme.css';
import './styles/app.css';
import './styles/screens.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell, type Ctx } from './shell/Shell';
import { Home } from './screens/home';
import { Progress } from './screens/progress';
import { Settings } from './screens/settings';
import { snapshot, startLive } from './lib/api';

const screens: Record<string, (c: Ctx) => React.ReactNode> = {
  home: c => <Home {...c} />, progress: c => <Progress {...c} />, settings: c => <Settings {...c} />,
};
const parse = () => { const [, screen = 'home', tab] = (location.hash || (snapshot() ? '#/progress' : '#/home')).split('/'); return { screen, tab }; };

function App() {
  const [route, setRoute] = useState(parse);
  useEffect(() => { const f = () => setRoute(parse()); addEventListener('hashchange', f); startLive(); return () => removeEventListener('hashchange', f); }, []);
  return <Shell route={route} screens={screens} />;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
