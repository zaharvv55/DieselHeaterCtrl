import { MeshDevice, Types } from '@meshtastic/core';
import { TransportWebBluetooth } from '@meshtastic/transport-web-bluetooth';

const statusEl = document.getElementById('status')!;
const logEl = document.getElementById('log')!;
const btnConnect = document.getElementById('btnConnect') as HTMLButtonElement;
const btnDisconnect = document.getElementById('btnDisconnect') as HTMLButtonElement;
const btnOn = document.getElementById('btnOn') as HTMLButtonElement;
const btnOff = document.getElementById('btnOff') as HTMLButtonElement;
const btnStatus = document.getElementById('btnStatus') as HTMLButtonElement;
const btnToggle = document.getElementById('btnToggle') as HTMLButtonElement;
const channelSelect = document.getElementById('channel') as HTMLSelectElement;
const destInput = document.getElementById('dest') as HTMLInputElement;

let device: MeshDevice | null = null;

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

btnConnect.addEventListener('click', async () => {
  try {
    if (!('bluetooth' in navigator)) {
      appendLog('Ошибка: Web Bluetooth не поддерживается в этом браузере. Используйте Chrome на Android.');
      return;
    }
    statusEl.textContent = 'Выбор Bluetooth-устройства...';
    const transport = await TransportWebBluetooth.create();
    device = new MeshDevice(transport);

    device.events.onDeviceStatus.subscribe((st) => {
      statusEl.textContent = 'Статус: ' + Types.DeviceStatusEnum[st];
      const ready = st === Types.DeviceStatusEnum.DeviceConnected || st === Types.DeviceStatusEnum.DeviceConfigured;
      setControlsEnabled(ready);
      btnConnect.disabled = ready;
    });

    device.events.onMessagePacket.subscribe((pkt) => {
      appendLog(`RX (!${(pkt.from >>> 0).toString(16)}): ${pkt.data}`);
      try {
        const obj = JSON.parse(pkt.data);
        if (obj.tele) {
          document.getElementById('mState')!.textContent = String(obj.tele.state ?? '—');
          document.getElementById('mCab')!.textContent = `${obj.tele.cab_t ?? '—'} °C`;
          document.getElementById('mVolt')!.textContent = `${obj.tele.volt ?? '—'} V`;
        }
      } catch { /* Обычное текстовое сообщение */ }
    });

    await device.configure();
    appendLog('Нода Meshtastic подключена и настроена');
  } catch (err) {
    appendLog('Ошибка подключения: ' + (err instanceof Error ? err.message : String(err)));
    statusEl.textContent = 'Ошибка подключения';
  }
});

btnDisconnect.addEventListener('click', async () => {
  if (device) {
    await device.disconnect();
    device = null;
    setControlsEnabled(false);
    btnConnect.disabled = false;
    statusEl.textContent = 'Отключено';
  }
});

btnOn.addEventListener('click', () => sendJsonCmd({ cmd: 'on' }));
btnOff.addEventListener('click', () => sendJsonCmd({ cmd: 'off' }));
btnStatus.addEventListener('click', () => sendJsonCmd({ cmd: 'status' }));
btnToggle.addEventListener('click', () => sendJsonCmd({ cmd: 'toggle' }));
