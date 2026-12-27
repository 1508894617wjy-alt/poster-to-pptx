# PPT Rebuild · by 冰冰瓜瓜猫

Turn a poster into an editable PowerPoint slide

[简体中文](README.md) · **English**

**[Open the web app](https://1508894617wjy-alt.github.io/ppt-rebuild/)** · **[Windows installer](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip)** · **[Agent skill](https://1508894617wjy-alt.github.io/ppt-rebuild/ppt-rebuild-layers.zip)** · [Benchmark data](BENCHMARK.md)

Change a number, move a product, or replace a photo when the only source you have is an image. Drop in a PNG, JPEG or WebP and export a PPTX you can keep editing in WPS Presentation or Microsoft PowerPoint. Free to use, with no account or API key. The interface is in Chinese. The labels below match the buttons on screen.

## Which parts can you move?

[**Explore the interactive demo**](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html#en) · [Download the editable PPTX](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.pptx) · [Read the test results](AUTO-LAYERS.en.md)

We gave the experimental agent a single water treatment poster without drawing any boxes. It exported **36 text boxes, 9 independent image layers and 1 native table**. Open the demo, select **Toggle layers** to hide a photo, then choose **Remove images** to inspect the background.

[![Open the layer viewer. This is the automatic result rendered in WPS.](auto-final.png)](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html#en)

In the downloaded slide, change the June total from 360 to 384 and manually update the daily average to 16. Parts of the upper right diagram were grouped or split incorrectly, and removal leaves visible marks. The 3D column chart remains a picture.

> **Availability**　The demo displays a precomputed result. Use the web app or the downloads above to convert your own poster. The current public tools require a selection for precise cutouts. Automatic object selection is still in testing.

## Move a product without moving the background

1. Drop a poster onto the page or paste a screenshot. Click **智能抠图** (Cut out subject). Drag a box around one object and leave a little space on all sides. If the selection overlaps an existing layer, click that layer’s label to turn it off first.
2. Check the cutout on the left and the estimated background on the right. Paint with **保留** (Keep) to restore missing details or **擦除** (Erase) to remove unwanted pixels. The faint guide on the left stays out of the exported PNG.
3. Choose **下载透明 PNG** (Download transparent PNG) or **加入 PPT 图层** (Add as a slide layer). Click **检查底图** (Inspect background). Check shadows, reflections, thin edges and nearby text. Use **整图保护** (Keep region together) for certificates and screenshots that should move with their internal text.
4. Click **下载 PPTX**. In the slide editor, move, resize, delete or replace the new image. Each cutout is a single raster image. Its lettering and parts move together. Icons retain pixels rather than editable vector paths.

## Try a real edit

Click **试用示例** (Try sample). In the lower-right table, change the June total from 360 to 384. Leave the number of days at 24 and manually update the daily average from 15 to 16. Export the slide and click into the table to check the cells.

| Goal | Control | Output |
| --- | --- | --- |
| Edit text and move objects | Default | Text boxes, individual images, supported native tables and a background |
| Keep the design of a complex table | 保留表格原貌 | Text boxes only for edited cells. Other pictures and text remain eligible for extraction |
| Change a few words | 仅转换我改过的地方 | Only changed text is separated. Picture and table extraction is paused |

Use **框图片** or **框图标** to draw simple rectangular regions. Blue boxes indicate editable text. Orange regions initially stay in the original image. Check dates, units, numbers and any text on an irregular background.

## Choose how to run it

### Windows

Extract [PPT-Rebuild-Windows.zip](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip), run `PPT-Rebuild-Setup.exe` and confirm. It creates a desktop shortcut for the current user. No administrator privileges are required. Set a recent Edge or Chrome as your default browser. Models and the sample image are included. The executable is unsigned. Compare its hash with [SHA256SUMS.txt](SHA256SUMS.txt) before running, or use the web app.

For portable use, rename the extracted file to `PPTRebuild.exe` and run it. The app listens only on the loopback interface and stops after 90 minutes without local resource requests. Right-click the tray icon to quit. To uninstall, exit the app and remove the shortcut and `%LOCALAPPDATA%\PPTRebuild\10`.

### Browser

The initial OCR download is about 17 MB. The first cutout adds about 4 MB. To prepare for offline use, click **准备离线使用** and wait for confirmation. Install via **安装到电脑** or the browser menu. Allow about 24 MB for cached assets. Repeat setup after clearing site data or upgrading. Downloads and the separate worked example require internet access.

### Agent skill

Extract [ppt-rebuild-layers.zip](https://1508894617wjy-alt.github.io/ppt-rebuild/ppt-rebuild-layers.zip) and put the entire `ppt-rebuild-layers` folder in your agent’s skills directory, for example `~/.agents/skills/` for Codex. Use Node.js 20+ with Edge or Chrome. From the skill folder run

```sh
npm install --ignore-scripts --no-audit --no-fund
node scripts/convert.cjs --setup
```

Setup downloads missing components and checks SHA-256 hashes. Reload your skills, attach the image and ask “Use $ppt-rebuild-layers to convert this poster into an editable PPTX at the highest quality. Separate the product and inspect the background.”

For direct command-line use, replace the example box with the left, top, width and height of the object in source pixels. Repeat `--box` for separate objects. Each box must be at least 24 pixels on both axes and at most five million pixels in area.

```sh
node scripts/convert.cjs poster.png slide.pptx --highest
node scripts/convert.cjs poster.png product.pptx --highest --box 548,101,458,238
```

The converter writes a PPTX and a JSON inventory that includes recognized text. The highest setting also exports a background preview and transparent PNGs for explicitly selected subjects. Keep these files private. Check the slide in an office application before delivery.

## What works and what needs review

- PP-OCRv4 runs locally in a Web Worker through ONNX Runtime Web. It estimates font size, weight and color. The app processes one image at a time, up to 25 MB, 18 megapixels, 8,000 pixels on the long side and 300 text candidates. Small text and calligraphy are prone to errors.
- Texture, boundaries and connected regions suggest photos and icons. For a selected subject, U²-NetP predicts the foreground. Edge refinement and background estimation run locally. Transparent products, shadows, low contrast and detailed textures can leave visible traces. The original hidden pixels are unknown.
- Aligned rows, numbers and separators help recover native tables. A complete grid of at least three rows and three columns works best. Merged cells, empty columns, complex headers, charts and formulas need review. Font, fill and border styles can differ.
- The site fetches static resources. Selected images, OCR, repairs and slide generation stay on the device. Removing an object is unsafe for redaction because a PPTX may still contain its media. See [third-party components](NOTICE.txt).

### Evidence from the box-guided version

We evaluated foreground coverage, false inclusion, residual marks, damage outside the object and the error after placing it back. U²-NetP passed 19 of 20 development scenes and 8 of 16 held-out scenes. IS-Net passed 19 and 9 respectively. Each object appears against two backgrounds. These are selected regions with known masks and clean backgrounds. They do not measure automatic detection across an entire poster.

We also exported one selected subject from each of seven real posters, including three held out for this round. All seven objects could be moved and removed in test copies rendered by WPS. A glass tank left base fragments. A pale cosmetic jar left a faint outline. Inspect the result before handing it over. [Scores, thresholds and failures](BENCHMARK.md) · [Evaluation code](verify.cjs)

## Worked example and reproducible edit

An earlier automatic run in Edge produced 36 text boxes, four photos, two icons and one native 4 × 7 table on the sample poster. The following sample received additional manual proofreading, background repair and alignment.

[Interactive comparison](https://1508894617wjy-alt.github.io/ppt-rebuild/example.html) · [Download sample PPTX](https://github.com/1508894617wjy-alt/ppt-rebuild/raw/refs/heads/main/editable.pptx) · [Original](source.png) · [Candidate regions](detect.png) · [Rebuilt slide](rebuilt.png) · [Edit script](verify.py)

![Detail comparison of the worked example](proof.png)

| Original | Edited slide after reopening in WPS |
| --- | --- |
| [![Original poster](source.png)](source.png) | [![Edited slide with a photo removed](edited.png)](edited.png) |

The finished sample contains 34 text-bearing shapes outside the table. Open a copy, change the two June numbers, replace “运行重点” with “巡检要点” at bottom left, and delete the first drainage photo under “典型场景”. Save, close and reopen. The blank photo area is intentional. The calligraphic title, metallic frames and 3D bars remain graphics. Chart labels can be edited but bar heights do not recalculate.

To reproduce these edits in a fresh checkout with Python 3.9+ and its standard library, run `python verify.py`. The script checks native objects and creates `edit-test.pptx`, refusing to overwrite it. It targets only the worked example.

For this example, prior 1920 × 1080 exports of both the rebuilt and edited files matched pixel for pixel before and after a save and reopen within WPS Presentation 12 and separately within PowerPoint 16. Rendering can vary across applications and devices. The new cutout tests above were rendered in WPS only.

## Feedback

[Open an issue](https://github.com/1508894617wjy-alt/ppt-rebuild/issues) with reproduction steps, your browser version and a sanitized example. Keep client originals and contact details private.
