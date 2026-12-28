# PPT Rebuild · by 冰冰瓜瓜猫

## [Download the Agent Skill](https://1508894617wjy-alt.github.io/ppt-rebuild/ppt-rebuild-layers.zip) and say “Make it editable”

Install the skill in your agent, attach a template screenshot or an AI-generated slide, and ask **“Make it editable”** or **“转可编辑”**. Open the resulting `.pptx` in PowerPoint or WPS to edit text, change individual table cells and move preserved lettering as a separate image.

**[Local agent setup](#local-agent)** · **[Doubao Work setup](#agent-setup)**

### [Open the web app for mainland China →](https://www.modelscope.cn/studios/wjy1508894617/ppt-rebuild?mode=full)

No installation needed. Click **试用示例** (Try sample), change the time for sector F from **56** to **59**, and download the PPTX. Images are processed in your browser. The first OCR run loads about 17.4 MB of resources.

[Original web app (GitHub Pages)](https://1508894617wjy-alt.github.io/ppt-rebuild/) · [Windows offline edition](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip) · [Try the PPTX](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.pptx) · [简体中文](README.md)

## Ever opened a PowerPoint template and found you couldn’t change a single word?

You finally find a layout you love. You click the title to type your own, and **the entire slide moves**. The file ends in `.pptx`, but the page is one flat image. Reusing the template means rebuilding it by hand.

Or you make a slide with **GPT or Doubao**. The design looks great, except for one date. WPS and PowerPoint cannot put a cursor inside the picture. You ask the AI to redraw it. The date is right this time, but another label has changed. A few rounds later, you’re running low on image credits.

**PPT Rebuild lets you save image credits for design and make revisions in PowerPoint.**

## How does a picture become an editable slide?

Look at **56** in the orange cell. It means 56 minutes in sector F. A PNG stores pixels. To make that cell editable, the converter has to recover the number, its row and its column.

| Stage | What PPT Rebuild does | What you can edit |
| --- | --- | --- |
| **Text detection and glyph matching** | PP-OCRv4 locates and reads text. For clear regions, the converter compares trial renderings of fonts and weights and estimates size, color and placement. | Type a new heading in the rebuilt text box. |
| **Layout and table reconstruction** | Repeated text centers, row spacing and rules reveal the grid. Recognized values go into native PowerPoint table cells. | Change the time in sector F from 56 to 59. The other 34 cells keep their values. |
| **Foreground separation and background repair** | The converter locates candidate photos and icons. For precise cutouts, U²-NetP estimates the foreground inside a specified region. Nearby pixels help fill the gap. | Move or replace a separate picture and inspect the area behind it. |
| **PPTX assembly** | Office Open XML stores the position, size and stacking order of text boxes, images and tables in a standard `.pptx`. | Reopen the file in WPS or PowerPoint and hand it to a colleague for another edit. |

**The local conversion pipeline uses no image generation credits.** A hosted agent may have its own usage limits and attachment policies.

## One slide, six sectors and 35 editable cells

**L7 lunar rover** is an original fictional competition project. The concept illustrations are AI-generated and all figures are simulated.

[![L7 competition slide](source.png)](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html#en)

Try changing the orange **56** to **59**, replacing the heading and removing the camera. Open the [interactive comparison](https://1508894617wjy-alt.github.io/ppt-rebuild/example.html) or [toggle the nine image regions](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html#en).

[![Three edits in WPS](proof.png)](https://1508894617wjy-alt.github.io/ppt-rebuild/example.html)

| Download | What you get |
| --- | --- |
| [Automatic result](https://1508894617wjy-alt.github.io/ppt-rebuild/L7-raw.pptx) | The project processed the PNG into 55 text boxes, five transparent lettering pictures, one icon fragment and a 5 × 7 native table. Some decorative marks were misread. |
| [Reviewed reconstruction](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.pptx) | Guidance and proofreading produced 38 text boxes, 9 picture regions and a 35-cell table. Each chart moves as a whole picture. |
| [Authoring file](https://1508894617wjy-alt.github.io/ppt-rebuild/editable.pptx) | The design used to create the PNG, including three native charts with editable data. |

[Input PNG](source.png) · [Detected regions](detect.png) · [Removal test](auto-removed.png) · [Test notes](AUTO-LAYERS.en.md)

<a id="agent-setup"></a>

## Use from a local agent or Doubao Work

[Windows with the Doubao skill](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip) · [Installation guide in Chinese](https://1508894617wjy-alt.github.io/ppt-rebuild/doubao.html) · [Full local skill](https://1508894617wjy-alt.github.io/ppt-rebuild/ppt-rebuild-layers.zip)

For Doubao Work on Windows, install v11, import the included small `ppt-rebuild-doubao.zip` into the desktop client's skill manager and select the local computer. Local file access and command execution are required. Desktop import and triggering have not been verified inside Doubao. This is a self-import package. Ordinary chat, mobile and cloud tasks cannot launch a program on your PC.

<a id="local-agent"></a>

For other agents, extract the [full skill package](https://1508894617wjy-alt.github.io/ppt-rebuild/ppt-rebuild-layers.zip) and install the entire `ppt-rebuild-layers` folder in your agent’s skills directory. Run `.\PPT-Rebuild.exe --check` then `.\PPT-Rebuild.exe input.png output.pptx --highest` in the folder. A current Edge or Chrome is required. Models are included. Double-click the portable executable for the local web UI. The optional macOS/Linux entry point needs Node.js 20+, Playwright, Chrome or Chromium and `node scripts/convert.cjs input.png output.pptx --highest`. It has not been tested on those systems.

## Move styled lettering and inspect the background

![WPS exports before and after removing six lettering layers](art-proof.png)

The new automatic sample contains five independently movable transparent lettering pictures, including the top-left L7 title. The letters in a picture cannot be typed over without losing the effect. Use `--art x,y,w,h` for an extra lettering selection, or `--box x,y,w,h` for a product. Review the original, the transparent crops, the cleared area and the actual presentation. Detailed photo backgrounds may be left intact. [WPS removal test](art-removed.png) · [Results and limitations](ART-TESTS.md)

## Prefer the web or Windows edition?

**[Mainland China (ModelScope)](https://www.modelscope.cn/studios/wjy1508894617/ppt-rebuild?mode=full)** · [Original web app (GitHub Pages)](https://1508894617wjy-alt.github.io/ppt-rebuild/) · [Download for Windows](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip) · [Review benchmarks and failure cases](BENCHMARK.md)

The converter runs locally without a separate OCR API key. If you use a hosted agent, check how it handles attachments before sharing sensitive images.

## Move a product without moving the background

1. Drop a poster onto the page or paste a screenshot. Click **智能抠图** (Cut out subject). Drag a box around one object and leave a little space on all sides. If the selection overlaps an existing layer, click that layer’s label to turn it off first.
2. Check the cutout on the left and the estimated background on the right. Paint with **保留** (Keep) to restore missing details or **擦除** (Erase) to remove unwanted pixels. The faint guide on the left stays out of the exported PNG.
3. Choose **下载透明 PNG** (Download transparent PNG) or **加入 PPT 图层** (Add as a slide layer). Click **检查底图** (Inspect background). Check shadows, reflections, thin edges and nearby text. Use **整图保护** (Keep region together) for certificates and screenshots that should move with their internal text.
4. Click **下载 PPTX**. In the slide editor, move, resize, delete or replace the new image. Each cutout is a single raster image. Its lettering and parts move together. Icons retain pixels rather than editable vector paths.

## Try a real edit

Click **试用示例** (Try sample). In the bottom-center table, click **56** in the last row of sector F and enter **59**. Export the deck and check that you can still edit the cell in WPS or PowerPoint.

## Choose how to run it

### Windows

Extract [PPT-Rebuild-Windows.zip](https://1508894617wjy-alt.github.io/ppt-rebuild/PPT-Rebuild-Windows.zip), run `PPT-Rebuild-Setup.exe` and confirm. It creates a desktop shortcut for the current user. No administrator privileges are required. Set a recent Edge or Chrome as your default browser. Models and the sample image are included. The executable is unsigned. Compare its hash with [SHA256SUMS.txt](SHA256SUMS.txt) before running, or use the web app.

For portable use, rename the extracted file to `PPTRebuild.exe` and run it. The app listens only on the loopback interface and stops after 90 minutes without local resource requests. Right-click the tray icon to quit. To uninstall, exit the app and remove the shortcut and `%LOCALAPPDATA%\PPTRebuild\11`.

### Browser

The initial OCR download is about 17 MB. The first cutout adds about 4 MB. To prepare for offline use, open the [original GitHub Pages app](https://1508894617wjy-alt.github.io/ppt-rebuild/), click **准备离线使用** and wait for confirmation. Install via **安装到电脑** or the browser menu. Allow about 24 MB for cached assets. Repeat setup after clearing site data or upgrading. Downloads and the separate worked example require internet access.

## What works and what needs review

- PP-OCRv4 runs locally in a Web Worker through ONNX Runtime Web. It estimates font size, weight and color. The app processes one image at a time, up to 25 MB, 18 megapixels, 8,000 pixels on the long side and 300 text candidates. Small text and calligraphy are prone to errors.
- Texture, boundaries and connected regions suggest photos and icons. For a selected subject, U²-NetP predicts the foreground. Edge refinement and background estimation run locally. Transparent products, shadows, low contrast and detailed textures can leave visible traces. The original hidden pixels are unknown.
- Aligned rows, numbers and separators help recover native tables. A complete grid of at least three rows and three columns works best. Merged cells, empty columns, complex headers, charts and formulas need review. Font, fill and border styles can differ.
- The site fetches static resources. Selected images, OCR, repairs and slide generation stay on the device. Removing an object is unsafe for redaction because a PPTX may still contain its media. See [third-party components](NOTICE.txt).

### Evidence from the box-guided version

We evaluated foreground coverage, false inclusion, residual marks, damage outside the object and the error after placing it back. U²-NetP passed 19 of 20 development scenes and 8 of 16 held-out scenes. IS-Net passed 19 and 9 respectively. Each object appears against two backgrounds. These are selected regions with known masks and clean backgrounds. They do not measure automatic detection across an entire poster.

We also exported one selected subject from each of seven real posters, including three held out for this round. All seven objects could be moved and removed in test copies rendered by WPS. A glass tank left base fragments. A pale cosmetic jar left a faint outline. Inspect the result before handing it over. [Scores, thresholds and failures](BENCHMARK.md) · [Evaluation code](verify.cjs)

## Worked example and reproducible edit

Run `python verify.py` in a fresh checkout using Python 3.9 or later. It checks the reviewed reconstruction, changes the top-left section title, removes the camera and sets the last time entry to 59 minutes. It then reopens `edit-test.pptx` to verify the changes. It refuses to overwrite an existing output. Removing a picture does not sanitize the file.

## Feedback

[Open an issue](https://github.com/1508894617wjy-alt/ppt-rebuild/issues) with reproduction steps, your browser version and a sanitized example. Keep client originals and contact details private.
