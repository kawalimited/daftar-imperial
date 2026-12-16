import { DEFAULT_CFG } from './config.js';
import { clone } from './utils.js';
import { fetchPublicConfig } from './services/api.js';
import { renderSite, initNavigation } from './modules/navigation.js';
import { initServerStatus } from './modules/server-status.js';
import { initRules } from './modules/rules.js';
import { initMemberCard } from './modules/member-card.js';
import { initRegistration } from './modules/registration.js';
import { initStatusCheck } from './modules/status.js';
import { initFaq } from './modules/faq.js';
import { initAdmin } from './modules/admin.js';
import { initAnimations } from './modules/animations.js';

let state = clone(DEFAULT_CFG);
const getState = () => state;

async function loadRemoteConfig() {
  try {
    const { res, data } = await fetchPublicConfig();
    if (res.ok && data.ok && data.config) {
      state = Object.assign(clone(DEFAULT_CFG), data.config);
      renderSite(state);
    }
  } catch {}
}

renderSite(state);
initNavigation(getState);
initServerStatus(getState);
initRules(getState);
initMemberCard();
initRegistration(getState);
initStatusCheck();
initFaq();
initAdmin({
  getState,
  defaultConfig: DEFAULT_CFG,
  onRender: () => renderSite(state),
  onReloadRemote: loadRemoteConfig
});
initAnimations();
loadRemoteConfig();
