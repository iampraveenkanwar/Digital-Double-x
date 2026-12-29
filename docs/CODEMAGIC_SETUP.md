# Codemagic & GitHub Actions Setup Guide (Free Unsigned IPA Builds)

You can generate `ProjectMirage-unsigned.ipa` for free using either **Codemagic** (configured in `codemagic.yaml`) or **GitHub Actions** (configured in `.github/workflows/build-unsigned-ipa.yml`).

---

## Option A: Codemagic (Free Tier)

Codemagic's free tier includes **500 build minutes/month** on Apple Silicon (`mac_mini_m2`) runners with zero credit card required.

### 1. Connect Your GitHub Repository
1. Push this repository (including `codemagic.yaml`) to your GitHub account.
2. Go to [codemagic.io](https://codemagic.io) and sign in with **GitHub**.
3. Click **Add application**, select your `overlayed` / `ProjectMirage` repository, and choose **iOS App** (or **Configure via `codemagic.yaml`**).
4. Codemagic will automatically detect `codemagic.yaml` and the `project-mirage-unsigned-ipa` workflow.

### 2. Triggering Builds
The `project-mirage-unsigned-ipa` workflow triggers automatically on:
- **Push to `main`**
- **Git tags matching `v*`** (e.g., `v1.0.0`)
- **Manual trigger**: In Codemagic, open the app and click **Start new build** → select `project-mirage-unsigned-ipa`.

### 3. Downloading `ProjectMirage-unsigned.ipa`
1. Wait for the build to turn green.
2. Open the finished build page and expand the **Artifacts** section on the right.
3. Download **`ProjectMirage-unsigned.ipa`** to your Windows PC.

---

## Option B: GitHub Actions (Alternative)

If your repository is hosted on GitHub, `.github/workflows/build-unsigned-ipa.yml` runs on `macos-15` runners (free for public repositories; 2,000 free minutes/month on private repositories, with macOS minutes counted at 10×).

### 1. Triggering Builds
- **Automatic**: Triggers on every `push` to `main` and every published GitHub Release.
- **Manual**: Go to **GitHub → Actions → Build Unsigned IPA → Run workflow**.

### 2. Downloading `ProjectMirage-unsigned.ipa`
1. Open the completed workflow run under the **Actions** tab.
2. Scroll down to **Artifacts** and click **`ProjectMirage-unsigned-ipa`** to download the zip containing `ProjectMirage-unsigned.ipa`.
3. On published GitHub Releases, `ProjectMirage-unsigned.ipa` is also attached directly to the Release assets.

---

## Next Step

Once `ProjectMirage-unsigned.ipa` is on your Windows PC, follow the [Windows Sideloadly Installation Guide](WINDOWS_INSTALLATION.md) to sign and install it on your iPhone.
