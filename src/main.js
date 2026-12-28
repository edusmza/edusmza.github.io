import { XR } from './engine/xr.js';
import { Sound } from './engine/audio.js';
import { Store } from './core/store.js';
import { App } from './app.js';
import { Dashboard } from './ui/panel.js';

const logs = [];
const log = (m) => { logs.push(`${new Date().toLocaleTimeString('es-AR')} ${m}`); if (logs.length > 60) logs.shift(); };
window.addEventListener('error', (e) => log('Error: ' + e.message));
window.addEventListener('unhandledrejection', (e) => log('Error: ' + (e.reason?.message || e.reason)));

const store = new Store(), snd = new Sound();
let dash, app;
try {
  const xr = new XR({ mount: document.getElementById('view'), log, onState: (s) => {
    // Si los lentes se conectan o se van en medio de algo, se cierra lo que estaba en curso y se guarda
    if ((s === 'vr' || s === 'listo') && app?.running && app.ses.modo !== (xr.inVR ? 'vr' : 'pantalla')) app.end();
    dash?.vrState(s); if (s === 'vr') setTimeout(() => app.menu(), 400); else if (s === 'listo' && !app?.running) app?.close();
  } });
  app = new App({ xr, snd, store, onChange: () => { if (!(xr.enQuest && xr.inVR)) dash?.render(); } }); // en los lentes solos, el panel no se ve: no gastar
  dash = new Dashboard({ app, xr, store, snd, logs });
  app.dash = dash; dash.applySettings(); dash.render(); dash.iniciarSonido();
  // Las letras de los carteles 3D necesitan la tipografía ya cargada
  const f = '"Atkinson Hyperlegible"'; Promise.all([document.fonts.load(`400 20px ${f}`), document.fonts.load(`700 20px ${f}`)]).finally(() => {
    xr.start((dt) => { app.update(dt); if (!(xr.enQuest && xr.inVR)) dash.tick(); });
    // Abierta desde el ícono de la biblioteca (?app=1): entra directo en realidad virtual
    xr.detect().then(() => { if (xr.enQuest && new URLSearchParams(location.search).has('app') && dash.vr === 'listo') { snd.unlock(); xr.enter(); } });
  });
  navigator.xr?.addEventListener?.('devicechange', () => xr.detect());
  // Si Air Link se corta, el parlante de los lentes desaparece: se vuelve a la salida de Windows para no quedar en silencio
  navigator.mediaDevices?.addEventListener?.('devicechange', async () => { if (!snd.salida) return dash.iniciarSonido(); const L = await navigator.mediaDevices.enumerateDevices(); if (!L.some((d) => d.deviceId === snd.salida.id)) { log('Se desconectó el audio de los lentes'); await snd.aWindows(); dash.render(); } });
  window.addEventListener('beforeunload', (e) => { if (app.running && app.task && xr.inVR) e.preventDefault(); });
  if ((location.protocol === 'https:' || location.hostname === 'localhost') && navigator.serviceWorker) {
    const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => log('Lista para usarse sin internet')).catch((e) => log('Sin modo sin internet: ' + e.message));
  }
  window.__campo = { xr, app, store, dash, snd };
} catch (e) { log(e.message); document.getElementById('panel').innerHTML = '<h1>No se puede mostrar la aplicación</h1><p></p>'; document.querySelector('#panel p').textContent = e.message + '. Probá con Chrome o Edge actualizado.'; console.error(e); }
