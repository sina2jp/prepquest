/* PrepQuest: answers the quests' old family-sync calls. Progress is saved to the learner's account by pq-sync.js; this file
   only says who is playing and where progress is kept. */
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
    mountConnect: function (host) { // where the family edition shows its sync panel: who is playing and where progress is kept
      var box = null, W = window;
      function draw() {
        if (!box) return;
        var P = W.PREPQUEST || {}, L = P.learner || null, A = W.PQ_ACCOUNT || {}, st = A.status || '';
        while (box.firstChild) box.removeChild(box.firstChild);
        var p = document.createElement('p');
        if (!L) { p.textContent = 'Not signed in.'; }
        else {
          p.appendChild(document.createTextNode('Playing as '));
          var b = document.createElement('b'); b.textContent = L.name || 'you'; p.appendChild(b);
          p.appendChild(document.createTextNode(L.pending || st === 'pending' ? '. Waiting for a parent\u2019s OK: until then, progress stays on this device.'
            : st === 'offline' || st === 'retrying' ? '. Offline right now: progress is kept on this device and saved to the account when you\u2019re back online.'
            : '. Progress saves to your account, so it follows you to any device.'));
        }
        box.appendChild(p);
        var a = document.createElement('a'); a.href = new URL((P.account || '../account/') + '?return=' + encodeURIComponent(location.href), location.href).href;
        a.textContent = 'Switch learner, parent view or sign out'; box.appendChild(a);
      }
      try { box = document.createElement('div'); host.appendChild(box); draw(); W.addEventListener('pq:account', draw); } catch (e) {}
      return { destroy: function () { try { W.removeEventListener('pq:account', draw); if (box && box.parentNode) box.parentNode.removeChild(box); } catch (e) {} }, update: draw };
    },
    connect: local, createFamily: local, ping: local, pairCreate: local, pairRedeem: local, disconnect: no, parseJoin: function () { return null; }, joinLink: function () { return ''; },
    endpointFor: function () { return ''; }, familyIdFor: function () { return ''; }, setSetting: function () { return false; }, request: function () { return null; },
    mirror: function () { return { at: '', devices: [], items: {} }; }, dashboardKeys: function () { return []; }, log: function () { return []; }, config: function () { return null; }, rules: function () { return {}; },
  };
})(window);
