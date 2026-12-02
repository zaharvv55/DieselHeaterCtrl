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

let device = null;
let targetLevel = 4;
let targetTemp = 22;
const knownNodes = new Map();

function appendLog(line) {
  const ts = new Date().toLocaleTimeString();
  logEl.textContent = `[${ts}] ${line}\n` + logEl.textContent;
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
  await device.sendText(text, dest, true, ch);
}

async function attachTransport(transport) {
  device = new MeshDevice(transport);

  device.events.onDeviceStatus.subscribe((st) => {
    statusEl.textContent = 'Статус: ' + Types.DeviceStatusEnum[st];
    const ready = st === Types.DeviceStatusEnum.DeviceConnected || st === Types.DeviceStatusEnum.DeviceConfigured;
    setControlsEnabled(ready);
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
    }
  });

  device.events.onMessagePacket.subscribe((pkt) => {
    appendLog(`RX (!${(pkt.from >>> 0).toString(16)}): ${pkt.data}`);
    try {
      const obj = JSON.parse(pkt.data);
      if (obj.tele) {
        document.getElementById('mState').textContent = String(obj.tele.state ?? '—');
        document.getElementById('mCab').textContent = `${obj.tele.cab_t ?? '—'} °C`;
        document.getElementById('mCase').textContent = `${obj.tele.case_t ?? '—'} °C`;
        document.getElementById('mVolt').textContent = `${obj.tele.volt ?? '—'} V`;
        document.getElementById('mLvl').textContent = `P${obj.tele.lvl ?? '—'}`;
        document.getElementById('mErr').textContent = `${obj.tele.ble ? 'OK' : 'NO'} / E${obj.tele.err ?? 0}`;
      }
    } catch { /* Обычный текст */ }
  });

  statusEl.textContent = 'Синхронизация с нодой...';
  await device.configure();
  appendLog('Нода Meshtastic подключена и готова.');
}

async function connectBle(acceptAllDevices) {
  statusEl.textContent = acceptAllDevices
    ? 'Поиск всех BLE-устройств...'
    : 'Поиск Meshtastic по UUID...';
  appendLog(
    acceptAllDevices
      ? 'Нажата кнопка «Все устройства BLE»'
      : 'Нажата кнопка «Подключить BLE»'
  );

  try {
    const navBle = navigator.bluetooth;
    if (!navBle) {
      statusEl.textContent = 'Web Bluetooth недоступен в этом браузере/контексте';
      appendLog('Ошибка: navigator.bluetooth отсутствует. Проверьте HTTPS или флаг chrome://flags/#enable-experimental-web-platform-features на Linux.');
      return;
    }

    let transport;
    if (acceptAllDevices) {
      const rawDev = await navBle.requestDevice({
        acceptAllDevices: true,
        optionalServices: [TransportWebBluetooth.ServiceUuid],
      });
      statusEl.textContent = `Подключение к ${rawDev.name || rawDev.id}...`;
      transport = await TransportWebBluetooth.createFromDevice(rawDev);
    } else {
      transport = await TransportWebBluetooth.create();
    }

    await attachTransport(transport);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog('Ошибка BLE: ' + msg);
    statusEl.textContent = 'Ошибка: ' + msg;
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
logEl.textContent = 'Нажмите «Подключить BLE» или «Все устройства BLE».\n';
