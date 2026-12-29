# Installing Project Mirage on iPhone from Windows (Sideloadly)

> [!IMPORTANT]
> `ProjectMirage-unsigned.ipa` is **unsigned**. A stock iPhone will reject an unsigned IPA. You **must** use **Sideloadly** on Windows with your own **free Apple Account** to sign the app for your personal device before it can be installed. No paid $99/year Apple Developer membership is required.

---

## 1. Prerequisites on Windows

1. **Apple USB Drivers (Required for Sideloadly)**:
   - Install **iTunes** (non-Microsoft Store classic 64-bit installer from Apple) **or** the **Apple Devices** app so Windows recognizes your iPhone.
2. **Sideloadly**:
   - Download and install **Sideloadly** for Windows (64-bit) from [sideloadly.io](https://sideloadly.io).
3. **Your iPhone & Lightning/USB-C Cable**:
   - Running **iOS 17.0 or later**.
   - Connect your iPhone to your Windows PC via USB and tap **Trust** on the *"Trust This Computer?"* prompt on your iPhone.

---

## 2. Sign & Install with Sideloadly

1. Launch **Sideloadly** on Windows.
2. Confirm your iPhone appears in the **iDevice** dropdown.
3. Drag and drop **`ProjectMirage-unsigned.ipa`** onto the IPA icon in Sideloadly.
4. In **Apple ID**, enter your own **free Apple Account** email.
5. Click **Start**.
   - Sideloadly will prompt you directly for your Apple Account password and Two-Factor Authentication code to request a free 7-day personal development certificate from Apple. *(Never share your password anywhere outside Sideloadly's own prompt.)*
6. Wait until Sideloadly displays **`Done.`**. **Project Mirage** is now installed on your iPhone's Home Screen.

---

## 3. Enable Developer Mode & Trust Certificate on iPhone

On your first sideloaded install on iOS 17+:

### A. Trust Your Developer Certificate
1. Open **Settings → General → VPN & Device Management**.
2. Under **Developer App**, tap your Apple ID email.
3. Tap **Trust "<Your Apple ID>"** and confirm **Trust**.

### B. Enable Developer Mode (Required on iOS 16/17+)
If launching the app shows *"Developer Mode Required"*:
1. Open **Settings → Privacy & Security → Developer Mode**.
2. Toggle **Developer Mode** **ON**.
3. Tap **Restart** when prompted.
4. After your iPhone reboots, unlock it and tap **Turn On** on the confirmation alert, then enter your passcode.

---

## 4. 7-Day Free Signing Refresh Cycle

Apps signed with a **free Apple Account** expire after **7 days**:
- **Symptom**: After 7 days, tapping Project Mirage will briefly flash or say *"Project Mirage is no longer available"*.
- **How to Refresh**:
  1. Connect your iPhone to Windows (or enable Sideloadly's **Wi-Fi Refresh** / **Sideloadly Daemon** in Windows).
  2. Re-run Sideloadly with the same `ProjectMirage-unsigned.ipa` and the same Apple ID.
  3. **Your data is safe**: Re-signing over the existing app preserves your saved palm photo and `RoutineConfiguration` settings.
- **Free Account Limits**: Apple allows up to **3 active sideloaded apps** per device and **10 App IDs per 7 days** on a free Apple Account.

---

## 5. First-Launch App Permissions

When you open **Project Mirage** and tap **Camera** or **Library** in **Configure** mode:
- Tap **Allow** for **Camera** (`NSCameraUsageDescription`) to capture a spectator's palm live.
- Tap **Allow Full Access** (or **Select Photos**) for **Photo Library** (`NSPhotoLibraryUsageDescription`) to import palm photos.
