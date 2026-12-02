import { MeshDevice, Types } from '@meshtastic/core';
import { TransportWebBluetooth } from '@meshtastic/transport-web-bluetooth';

const statusEl = document.getElementById('status')!;
const logEl = document.getElementById('log')!;
const btnConnect = document.getElementById('btnConnect') as HTMLButtonElement;
const btnConnectAll = document.getElementById('btnConnectAll') as HTMLButtonElement;
const btnDisconnect = document.getElementById('btnDisconnect') as HTMLButtonElement;
const btnOn = document.getElementById('btnOn') as HTMLButtonElement;
const btnOff = document.getElementById('btnOff') as HTMLButtonElement;
const btnStatus = document.getElementById('btnStatus') as HTMLButtonElement;
const btnToggle = document.getElementById('btnToggle') as HTMLButtonElement;
const btnLvlMinus = document.getElementById('btnLvlMinus') as HTMLButtonElement;
const btnLvlSend = document.getElementById('btnLvlSend') as HTMLButtonElement;
const btnLvlPlus = document.getElementById('btnLvlPlus') as HTMLButtonElement;
const btnTmpMinus = document.getElementById('btnTmpMinus') as HTMLButtonElement;
const btnTmpSend = document.getElementById('btnTmpSend') as HTMLButtonElement;
const btnTmpPlus = document.getElementById('btnTmpPlus') as HTMLButtonElement;
const channelSelect = document.getElementById('channel') as HTMLSelectElement;
const destInput = document.getElementById('dest') as HTMLInputElement;
const nodeSelect = document.getElementById('nodeSelect') as HTMLSelectElement;

let device: MeshDevice | null = null;
let targetLevel = 4;
let targetTemp = 22;
const knownNodes = new Map<string, string>();

function appendLog(line: string) {
  const ts = new Date().toLocaleTimeString();
  logEl.textContent = `[${ts}] ${line}\n` + logEl.textContent;
}

function setControlsEnabled(enabled: boolean) {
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

function parseDest(raw: string): Types.Destination {
  const s = raw.trim().toLowerCase();
  if (!s || s === 'broadcast') return 'broadcast';
  if (s.startsWith('!')) return parseInt(s.slice(1), 16) >>> 0;
  return parseInt(s, 10) >>> 0;
}

async function sendJsonCmd(payload: Record<string, unknown>) {
  if (!device) return;
  const text = JSON.stringify(payload);
  const ch = Number(channelSelect.value) as Types.ChannelNumber;
  const dest = parseDest(destInput.value);
  appendLog(`TX -> ${text}`);
  await device.sendText(text, dest, true, ch);
}

async function attachTransport(transport: TransportWebBluetooth) {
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
        document.getElementById('mState')!.textContent = String(obj.tele.state ?? '—');
        document.getElementById('mCab')!.textContent = `${obj.tele.cab_t ?? '—'} °C`;
        document.getElementById('mCase')!.textContent = `${obj.tele.case_t ?? '—'} °C`;
        document.getElementById('mVolt')!.textContent = `${obj.tele.volt ?? '—'} V`;
        document.getElementById('mLvl')!.textContent = `P${obj.tele.lvl ?? '—'}`;
        document.getElementById('mErr')!.textContent = `${obj.tele.ble ? 'OK' : 'NO'} / E${obj.tele.err ?? 0}`;
      }
    } catch { /* Обычный текст */ }
  });

  await device.configure();
  appendLog('Нода Meshtastic подключена и готова.');
}

async function connectBle(acceptAllDevices: boolean) {
  try {
    const navBle = (navigator as unknown as {
      bluetooth?: { requestDevice: (opts: unknown) => Promise<BluetoothDevice> };
    }).bluetooth;
    if (!navBle) {
      statusEl.textContent = 'Web Bluetooth отсутствует (нужен Chrome по HTTPS / флаг на Linux)';
      appendLog('Ошибка: navigator.bluetooth недоступен.');
      return;
    }

    statusEl.textContent = 'Выбор Bluetooth-устройства...';
    let transport: TransportWebBluetooth;
    if (acceptAllDevices) {
      const rawDev = await navBle.requestDevice({
        acceptAllDevices: true,
        optionalServices: [TransportWebBluetooth.ServiceUuid],
      });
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
