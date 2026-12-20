# ROOM OS — Raspberry Pi installation guide

**Software verification is approved and the feature list is frozen. [NEEDS-TEST] This process has not run on a Raspberry Pi.**
The application still uses simulated devices. Physical lighting adapters, screen backlight control,
touch-to-wake, actual shutdown, and Pi performance are not verified. Follow this only after owner
approval and hardware arrival. The prepared code bundle needs no GitHub login on the Pi.
No main merge, history rewrite or public hosting is needed.

Use a keyboard and mouse for setup. Run each command block in order and stop if it reports an
error. Commands marked **on the Pi** go into the Pi desktop Terminal, not the Mac Terminal.
Do not type the surrounding triple backticks. Your password is invisible while `sudo` asks for it.

## 1. Prepare the Pi

Use Raspberry Pi Imager to install **Raspberry Pi OS 64-bit with the desktop**. Set your username,
password, hostname and home Wi-Fi in Imager. Keep these credentials off GitHub. Enable SSH only if
you want to copy files over your home network. Choose desktop auto-login in Control Centre (or
`sudo raspi-config`), and use the Wayland/labwc desktop. These follow the official
[Pi kiosk guide](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/) and
[configuration documentation](https://www.raspberrypi.com/documentation/computers/configuration.html).

For the 7-inch Touch Display 2, use **Preferences → Control Centre → Screens → Orientation** to
choose landscape, giving 1280 × 720. Check all four touch corners after rotation. The official
[Touch Display 2 guide](https://www.raspberrypi.com/documentation/accessories/touch-display-2.html)
covers attachment and rotation. Do not guess connector orientation. Set the Pi's correct time zone
and confirm its clock has synchronized before testing schedules. Disable desktop screen blanking
for the first kiosk test; ROOM OS's current sleep screen is software only.

## 2. Copy and unpack the prepared bundle

The verified delivery includes `room-os-pi-code.tar.gz` and
`room-os-pi-code.tar.gz.sha256`. Copy both onto a USB drive. On the Pi, use the file manager
to copy both into your **Downloads** folder. Do not extract the archive in the file manager.
No Git checkout, Node.js installation or frontend build is needed on the Pi.

**On the Pi**, check the transfer, then unpack into a new installation folder:

```sh
cd "$HOME/Downloads"
sha256sum -c room-os-pi-code.tar.gz.sha256
```

Continue only when it says `room-os-pi-code.tar.gz: OK`:

```sh
mkdir "$HOME/room-os-install"
tar -xzf "$HOME/Downloads/room-os-pi-code.tar.gz" -C "$HOME/room-os-install"
cd "$HOME/room-os-install"
```

If the folder already exists, stop and check whether you previously attempted installation.
The bundle excludes Git history, Mac dependencies, databases and bedroom artwork. It is a
transfer package, not a replacement repository. The original Git history remains intact.

## 3. Install the backend and automatic startup on the Pi

In a terminal **on the Pi**, from `~/room-os-install`:

```sh
cd "$HOME/room-os-install"
sudo apt update
sudo apt install python3-venv chromium curl
python3 -m venv "$HOME/room-os-setup"
"$HOME/room-os-setup/bin/python" -m pip install 'uv==0.13.13'
sudo bash deploy/install-pi.sh "$HOME/room-os-setup/bin/uv"
```

The installer accepts only a 64-bit Raspberry Pi, refuses to overwrite an existing installation,
and checks that every hub uses the simulated adapter. It installs the locked Python dependencies,
a dedicated service account, and the existing backend systemd unit. Dependencies are installed
using [uv's locked synchronization](https://docs.astral.sh/uv/concepts/projects/sync/); ARM64
installation remains **[NEEDS-TEST]**. Internet is needed for initial packages, not routine control.

The backend starts at boot and restarts after a crash. Its database and artwork live under
`/var/lib/room-os`; code lives under `/opt/room-os/current`. Settings are in
`/etc/room-os/room-os.env`. The shipped network list permits loopback and private home networks;
an empty list would deny everyone. You can narrow it to loopback plus your actual home subnet.
Do not enable router port forwarding or public tunnels.

```sh
curl --fail http://127.0.0.1:8000/api/v1/health
sudo systemctl status room-os --no-pager
```

Expect `status: ok` and `mode: simulation`. Open `http://127.0.0.1:8000/` on the Pi, or
`http://<your-pi-hostname>.local:8000/` from home Wi-Fi. If startup fails, inspect
`sudo journalctl -u room-os -n 80 --no-pager`; do not rerun the installer over existing files.

## 4. Transfer the private artwork separately

On the Mac, copy the **whole `b13` folder** from the project’s `frontend/room-private/`
folder onto your private USB drive. On the Pi, use the file manager to copy that folder
into **Downloads**, so the files are under `Downloads/b13/` (not `b13/b13/`). This is the
already validated runtime package; do not substitute either original ZIP. Keep it separate
from the code bundle and never add it to Git. **On the Pi:**

```sh
test -d "$HOME/Downloads/b13" && sudo cp -R "$HOME/Downloads/b13" /var/lib/room-os/room-private/
sudo chown -R roomos:roomos /var/lib/room-os/room-private
sudo find /var/lib/room-os/room-private -type d -exec chmod 0750 {} +
sudo find /var/lib/room-os/room-private -type f -exec chmod 0640 {} +
```

Refresh ROOM OS. Both Room and Posters should show the supplied bedroom. Controls remain usable
without the artwork. Keep the original B13 and Dashboard ZIPs on your Mac as the private originals.

## 5. Enable the fullscreen kiosk

As the Pi's normal desktop user (not root), from `~/room-os-install`:

```sh
cd "$HOME/room-os-install"
mkdir -p "$HOME/.config/systemd/user" "$HOME/.config/labwc"
cp deploy/systemd/room-os-kiosk.service "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
```

Append the startup command once, preserving existing desktop startup commands. The first line
backs up an existing file without replacing an earlier backup. **On the Pi:**

```sh
if [ -f "$HOME/.config/labwc/autostart" ] && [ ! -e "$HOME/.config/labwc/autostart.before-room-os" ]; then
  cp "$HOME/.config/labwc/autostart" "$HOME/.config/labwc/autostart.before-room-os"
fi
touch "$HOME/.config/labwc/autostart"
if ! grep -Fq 'systemctl --user restart room-os-kiosk.service' "$HOME/.config/labwc/autostart"; then
  printf '\n%s\n' '(systemctl --user import-environment WAYLAND_DISPLAY XDG_RUNTIME_DIR; systemctl --user restart room-os-kiosk.service) &' >> "$HOME/.config/labwc/autostart"
fi
```

Save any other open work, then reboot **the Pi**:

```sh
sudo reboot
```

After login, labwc starts the user service after the graphical session is ready;
the kiosk launcher waits for the backend, then opens Chromium fullscreen on the local app. The
browser uses a separate profile and systemd restarts it if it exits. No disabled browser security
or administrator browser account is required. Automatic startup, display scaling and touchscreen
behavior remain **[NEEDS-TEST]** until this runs on the actual Pi.

To exit for maintenance, run `systemctl --user stop room-os-kiosk` from SSH or another terminal.
With a keyboard, press Ctrl+Alt+F2, log in as your normal Pi user and run that command;
Ctrl+Alt+F1 or Ctrl+Alt+F7 returns to the desktop (which key works depends on the OS session).
Remove the added autostart line to stop kiosk startup at subsequent logins. To disable the backend,
use `sudo systemctl disable --now room-os`; this preserves the database and artwork.

## 6. Acceptance after hardware arrives

1. Reboot twice: backend and fullscreen kiosk must start without manual intervention.
2. Check nine lights, Room/Posters, scene save/activate and settings after another reboot.
3. Test a scheduled routine at the correct local time with the browser closed; inspect its run log.
4. Connect a phone on Wi-Fi; change a simulated light from each screen and confirm synchronization.
5. Remove internet access while retaining the home network; core control must continue. Check that
   schedules remain held if the clock is untrusted. RTC behavior is not yet verified.
6. Check touch accuracy, readable controls, display sleep/wake and responsiveness on the actual Pi.
7. Make a backup before future upgrades: stop the backend, copy `/var/lib/room-os` and
   `/etc/room-os/room-os.env` to private backup storage, then start the backend again.

Physical IR, RF and BLE control requires a separate approved hardware integration phase. Passing
this checklist in simulation does not certify any physical device or radio protocol.

## Rebuilding the bundle later (maintainer, on the Mac)

The owner already has the built bundle. These commands are only needed after approved source
changes. From the ROOM OS repository root with Node.js 22+ and frontend dependencies installed:

```sh
npm --prefix frontend run build:pi
COPYFILE_DISABLE=1 tar --exclude='__pycache__' --exclude='*.pyc' --exclude='.DS_Store' \
  -czf ../room-os-pi-code.tar.gz \
  backend/src backend/pyproject.toml backend/uv.lock backend/README.md \
  config/inventory config/room frontend/dist-pi deploy
(cd .. && shasum -a 256 room-os-pi-code.tar.gz > room-os-pi-code.tar.gz.sha256)
```

Keep the allowlist above. Never archive the entire repository or `frontend/room-private/` for a
code-only transfer. The separate artwork transfer contains private bedroom images.
