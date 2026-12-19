import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import { loadStoredLocale } from './i18n.ts';
import { mountSite } from './render.ts';

const root = document.getElementById('site-root');
if (root) {
  mountSite(root, loadStoredLocale());
}
