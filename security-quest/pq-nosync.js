/* PrepQuest: no cloud sync. Everything stays on this device; this file answers the quests' sync calls and sends nothing. */
(function (root) {
  'use strict';
  var K = { config: 'familyApps.sync.v1', state: 'familyApps.sync.state.v1', mirror: 'familyApps.sync.mirror.v1', backup: 'familyApps.sync.backup.v1', lease: 'familyApps.sync.lease.v1',
    rewards: 'familyApps.rewards.v1', pin: 'familyApps.pin.v1', aiKey: 'familyApps.anthropicKey.v1', walletAdjust: 'familyApps.walletAdjust.v1', ticketApprovals: 'familyApps.ticketApprovals.v1',
    look: 'familyApps.look.v1', wallet: 'familyApps.wallet.v1', walletTime: 'familyApps.walletTime.v1', tickets: 'familyApps.tickets.v1', inventory: 'familyApps.inventory.v1',
    requestsDone: 'familyApps.requestsDone.v1', skin: 'questKit.skin', health: 'familyApps.syncHealth.v1', devices: 'familyApps.devices.v1', time: 'familyApps.time.v1', tokenOps: 'familyApps.tokens.v1',
    device: 'familyApps.device.v1', lease2: 'familyApps.timeLease.v1', tokenReq: 'familyApps.tokenRequests.v1', tokenReq2: 'familyApps.tokenRequests.v2', walletAdjust2: 'familyApps.walletAdjust.v2',
    player: 'familyApps.player.v1', gpStats: 'familyApps.gpStats.v1', appVersions: 'familyApps.appVersions.v1' };
  function no() {}
  function off() { return no; }
  function gone() { return { destroy: no, update: no }; }
  function local() { return Promise.reject(new Error('This edition keeps everything on this device.')); }
  function status() { return { connected: false, role: null, state: 'off', text: '', pending: 0 }; }
  root.FamilySync = {
    VERSION: 'local', KEYS: K, APPS: ['math', 'language', 'code', 'music', 'grammar', 'security'],
    summaryKey: function (app) { return 'familyApps.summary.' + app + '.v1'; }, newAppsReady: function () { return true; },
    kidValue: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }, isGpKey: function (k) { return /@gp$/.test(String(k || '')); },
    configure: no, register: function () { return true; }, start: status, stop: no, isConnected: function () { return false; }, role: function () { return null; },
    status: status, onStatus: off, onUpdate: off, pinIsSet: function () { return false; }, checkPin: function () { return Promise.resolve(false); },
    makePinRecord: local, setPin: local, writeSummary: function () { return false; }, applyParentRequests: no, syncNow: function () { return Promise.resolve([]); }, flush: no,
    look: function () { return 'grove'; }, mountStatus: gone, mountPracticeBanner: gone,
    mountConnect: function (host) { // where the family edition shows its sync panel: say plainly how this edition keeps data
      var p = null;
      try { p = document.createElement('p'); p.textContent = 'This edition keeps everything on this device and sends nothing anywhere.' + ({ grammar: ' To move progress to another device, use the backup code below.', security: ' To move progress to another device, use Progress & backup.' }['security'] || ''); host.appendChild(p); } catch (e) {}
      return { destroy: function () { try { if (p && p.parentNode) p.parentNode.removeChild(p); } catch (e) {} }, update: no };
    },
    connect: local, createFamily: local, ping: local, pairCreate: local, pairRedeem: local, disconnect: no, parseJoin: function () { return null; }, joinLink: function () { return ''; },
    endpointFor: function () { return ''; }, familyIdFor: function () { return ''; }, setSetting: function () { return false; }, request: function () { return null; },
    mirror: function () { return { at: '', devices: [], items: {} }; }, dashboardKeys: function () { return []; }, log: function () { return []; }, config: function () { return null; }, rules: function () { return {}; },
  };
})(window);
