import { MeshDevice, Types, TransportWebBluetooth } from '../vendor/meshtastic-webble.js';

const statusEl = document.getElementById('status');
const logEl = document.getElementById('log');
const btnConnect = document.getElementById('btnConnect');
const btnConnectAll = document.getElementById('btnConnectAll');
const btnDisconnect = document.getElementById('btnDisconnect');
const btnOn = document.getElementById('btnOn');
const btnOff = document.getElementById('btnOff');
const btnStatus = document.getElementById('btnStatus');
const btnToggle = document.getElementById('btnToggle');
const btnLvlMinus = document.getElementById('btnLvlMinus');
const btnLvlSend = document.getElementById('btnLvlSend');
const btnLvlPlus = document.getElementById('btnLvlPlus');
const btnTmpMinus = document.getElementById('btnTmpMinus');
const btnTmpSend = document.getElementById('btnTmpSend');
const btnTmpPlus = document.getElementById('btnTmpPlus');
const channelSelect = document.getElementById('channel');
const destInput = document.getElementById('dest');
const nodeSelect = document.getElementById('nodeSelect');

window.__webBleLoaded = true;
if (typeof window.__setModuleReady === 'function') {
  window.__setModuleReady('ДА (src/main.js активен)');
}

let device = null;
let targetLevel = 4;
let targetTemp = 22;
const knownNodes = new Map();

function appendLog(line) {
  if (typeof window.__dbg === 'function') {
    window.__dbg(line);
  } else {
    const ts = new Date().toLocaleTimeString();
    logEl.textContent = `[${ts}] ${line}\n` + logEl.textContent;
  }
}

function setControlsEnabled(enabled) {
  btnDisconnect.disabled = !enabled;
  btnOn.disabled = !enabled;
  btnOff.disabled = !enabled;
  btnStatus.disabled = !enabled;
  btnToggle.disabled = !enabled;
  btnLvlSend.disabled = !enabled;
  btnTmpSend.disabled = !enabled;
  btnConnect.disabled = enabled;
  btnConnectAll.disabled = enabled;
}

function parseDest(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'broadcast') return 'broadcast';
  if (s.startsWith('!')) return parseInt(s.slice(1), 16) >>> 0;
  return parseInt(s, 10) >>> 0;
}

async function sendJsonCmd(payload) {
  if (!device) return;
  const text = JSON.stringify(payload);
  const ch = Number(channelSelect.value);
  const dest = parseDest(destInput.value);
  appendLog(`TX -> ${text}`);
  try {
    await device.sendText(text, dest, true, ch);
    statusEl.textContent = `Отправлено в канал ${ch}: ${text}`;
  } catch (err) {
    const name = err instanceof Error ? err.name : 'TX';
    const msg = err instanceof Error ? err.message : (typeof err === 'object' && err !== null ? JSON.stringify(err) : String(err));
    appendLog(`ОШИБКА TX [${name}]: ${msg}`);
    statusEl.textContent = `Ошибка отправки: ${msg}`;
  }
}

async function attachTransport(transport) {
  appendLog('Шаг 3: создание MeshDevice(transport)...');
  device = new MeshDevice(transport);
  let gattReady = false;

  device.events.onDeviceStatus.subscribe((st) => {
    const stName = Types.DeviceStatusEnum[st] || String(st);
    statusEl.textContent = 'Статус: ' + stName;
    appendLog('DeviceStatus => ' + stName);
    const ready = st === Types.DeviceStatusEnum.DeviceConnected || st === Types.DeviceStatusEnum.DeviceConfigured;
    if (ready) gattReady = true;
    if (st === Types.DeviceStatusEnum.DeviceDisconnected) gattReady = false;
    setControlsEnabled(ready);
  });

  device.events.onMyNodeInfo.subscribe((info) => {
    const myHex = '!' + (info.myNodeNum >>> 0).toString(16).padStart(8, '0');
    appendLog(`Подключена своя нода: ${myHex}`);
  });

  device.events.onNodeInfoPacket.subscribe((nodeInfo) => {
    const idHex = '!' + (nodeInfo.num >>> 0).toString(16).padStart(8, '0');
    const name = nodeInfo.user?.longName || nodeInfo.user?.shortName || idHex;
    if (!knownNodes.has(idHex)) {
      knownNodes.set(idHex, name);
      const opt = document.createElement('option');
      opt.value = idHex;
      opt.textContent = `${name} (${idHex})`;
      nodeSelect.appendChild(opt);
      appendLog(`Обнаружен узел: ${name} (${idHex})`);
    }
  });

  device.events.onChannelPacket.subscribe((ch) => {
    if (ch.role === 0) return;
    const chName = ch.settings?.name?.trim() || (ch.index === 0 ? 'Primary' : `Канал ${ch.index}`);
    const existing = Array.from(channelSelect.options).find((o) => Number(o.value) === ch.index);
    if (existing) {
      existing.textContent = `${ch.index} (${chName})`;
    } else {
      const opt = document.createElement('option');
      opt.value = String(ch.index);
      opt.textContent = `${ch.index} (${chName})`;
      channelSelect.appendChild(opt);
    }
  });

  device.events.onMessagePacket.subscribe((pkt) => {
    appendLog(`RX (!${(pkt.from >>> 0).toString(16).padStart(8, '0')}): ${pkt.data}`);
    const raw = String(pkt.data || '').trim();
    const lbrace = raw.indexOf('{');
    const rbrace = raw.lastIndexOf('}');
    if (lbrace < 0 || rbrace <= lbrace) return;
    try {
      const obj = JSON.parse(raw.slice(lbrace, rbrace + 1));
      if (obj.tele) {
        document.getElementById('mState').textContent = String(obj.tele.state ?? '—');
        document.getElementById('mCab').textContent = `${obj.tele.cab_t ?? '—'} °C`;
        document.getElementById('mCase').textContent = `${obj.tele.case_t ?? '—'} °C`;
        document.getElementById('mVolt').textContent = `${obj.tele.volt ?? '—'} V`;
        document.getElementById('mLvl').textContent = `P${obj.tele.lvl ?? '—'}`;
        document.getElementById('mErr').textContent = `${obj.tele.ble ? 'OK' : 'NO'} / E${obj.tele.err ?? 0}`;
        if (typeof obj.tele.lvl === 'number') {
          targetLevel = obj.tele.lvl;
          btnLvlSend.textContent = `P${targetLevel}`;
        }
      } else if (obj.res) {
        statusEl.textContent = obj.res === 'ok'
          ? `Выполнено: ${obj.action || 'cmd'} [${obj.state || ''}]`
          : `Ошибка: ${obj.msg || obj.action || 'err'}`;
      }
    } catch { /* Обычный текст */ }
  });

  statusEl.textContent = 'Синхронизация с нодой...';
  appendLog('Шаг 4: вызов device.configure()...');
  await device.configure();
  if (gattReady || device.deviceStatus === Types.DeviceStatusEnum.DeviceConnected || device.deviceStatus === Types.DeviceStatusEnum.DeviceConfigured) {
    setControlsEnabled(true);
  }
  appendLog('Шаг 5: нода Meshtastic подключена и готова.');
}

async function connectBle(acceptAllDevices) {
  statusEl.textContent = acceptAllDevices
    ? 'Запрос всех BLE-устройств...'
    : 'Запрос Meshtastic по UUID...';
  appendLog(
    acceptAllDevices
      ? 'Шаг 1: клик «Все устройства BLE»'
      : 'Шаг 1: клик «Подключить BLE»'
  );

  try {
    const navBle = navigator.bluetooth;
    if (!navBle) {
      statusEl.textContent = 'Web Bluetooth недоступен в этом браузере/контексте';
      appendLog('СТОП: navigator.bluetooth отсутствует. Нужен Chrome по HTTPS или флаг chrome://flags/#enable-experimental-web-platform-features на Linux.');
      return;
    }

    let transport;
    if (acceptAllDevices) {
      appendLog('Шаг 2: navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [...] })');
      const rawDev = await navBle.requestDevice({
        acceptAllDevices: true,
        optionalServices: [TransportWebBluetooth.ServiceUuid],
      });
      appendLog(`Выбрано устройство: name="${rawDev.name || ''}" id=${rawDev.id}`);
      statusEl.textContent = `Подключение GATT к ${rawDev.name || rawDev.id}...`;
      transport = await TransportWebBluetooth.createFromDevice(rawDev);
    } else {
      appendLog(`Шаг 2: TransportWebBluetooth.create() (фильтр UUID ${TransportWebBluetooth.ServiceUuid})`);
      transport = await TransportWebBluetooth.create();
    }

    await attachTransport(transport);
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error';
    const msg = err instanceof Error ? err.message : String(err);
    appendLog(`ОШИБКА BLE [${name}]: ${msg}`);
    statusEl.textContent = `Ошибка (${name}): ${msg}`;
  }
}

btnConnect.addEventListener('click', () => connectBle(false));
btnConnectAll.addEventListener('click', () => connectBle(true));

btnDisconnect.addEventListener('click', async () => {
  if (device) {
    await device.disconnect();
    device = null;
    setControlsEnabled(false);
    statusEl.textContent = 'Отключено';
    appendLog('Соединение закрыто.');
  }
});

nodeSelect.addEventListener('change', () => {
  destInput.value = nodeSelect.value;
});

btnLvlMinus.addEventListener('click', () => {
  targetLevel = Math.max(1, targetLevel - 1);
  btnLvlSend.textContent = `P${targetLevel}`;
});
btnLvlPlus.addEventListener('click', () => {
  targetLevel = Math.min(10, targetLevel + 1);
  btnLvlSend.textContent = `P${targetLevel}`;
});
btnLvlSend.addEventListener('click', () => sendJsonCmd({ cmd: 'level', val: targetLevel }));

btnTmpMinus.addEventListener('click', () => {
  targetTemp = Math.max(8, targetTemp - 1);
  btnTmpSend.textContent = `${targetTemp} °C`;
});
btnTmpPlus.addEventListener('click', () => {
  targetTemp = Math.min(36, targetTemp + 1);
  btnTmpSend.textContent = `${targetTemp} °C`;
});
btnTmpSend.addEventListener('click', () => sendJsonCmd({ cmd: 'temp', val: targetTemp }));

btnOn.addEventListener('click', () => sendJsonCmd({ cmd: 'on' }));
btnOff.addEventListener('click', () => sendJsonCmd({ cmd: 'off' }));
btnStatus.addEventListener('click', () => sendJsonCmd({ cmd: 'status' }));
btnToggle.addEventListener('click', () => sendJsonCmd({ cmd: 'toggle' }));

statusEl.textContent = 'Готов к подключению';
appendLog('Клиент Meshtastic WebBLE готов. Нажмите «Подключить BLE» или «Все устройства BLE».');
