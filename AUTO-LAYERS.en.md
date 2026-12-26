# Bingguo PPT · Automatic layer extraction preview

[简体中文](AUTO-LAYERS.md) · [Editable sample](https://1508894617wjy-alt.github.io/poster-to-pptx/auto-layers.pptx) · [Source](source.png) · [Largest layer moved](auto-move.png) · [Extracted images removed](auto-removed.png)

We gave the experimental agent one [existing demo poster](https://github.com/1508894617wjy-alt/poster-to-pptx/blob/main/source.png) without drawing boxes. It exported **36 text boxes, 9 independent image layers and 1 native table**. This preview contains the results of a local experiment. The web app and the previous skill still use their existing controls.

[![Original layout in WPS](auto-final.png)](https://1508894617wjy-alt.github.io/poster-to-pptx/auto-layers.pptx)

## Try an edit

1. Open a copy of the PPTX. In the June column at the bottom right, change 360 to 384. Manually update the daily average from 15 to 16.
2. Move the second photo in the middle column to the left. Check the adjacent text and the old photo location.
3. [Inspect the slide with extracted images removed](auto-removed.png). Look for artifacts under the top photo and in the upper right diagram. The table is editable. The 3D bar chart is still an image. The nine layers include fragments of larger objects.

Open the [interactive demo](https://1508894617wjy-alt.github.io/poster-to-pptx/auto-layers.html#en) to toggle layers. The WPS images are actual renders. The interactive layer view keeps the source lettering to show cutout edges. The demo requires no model installation and contains no conversion engine.

## Validation

The example above was used in development. A separate set of four real posters yielded 93 text boxes, 21 image layers and one native table. Without clean reference backgrounds, these counts cannot measure residual artifacts. One near-duplicate was used for regression only.

Three additional synthetic posters contained 12 reference objects. Greedy one-to-one matching by descending intersection over union (IoU) found 7 objects at IoU ≥ 0.50. Five passed every strict check. Two pages had misses despite no warnings. This small sample cannot predict performance on arbitrary posters.

Strict criteria require IoU ≥ 0.85, precision and recall ≥ 90%, background mean absolute error within the object ≤ 10, and visible residue ≤ 5%. Page-level thresholds are ≤ 2% spill and ≤ 3 mean absolute recomposition error. Color errors use the 0–255 scale.

## How the preview was made

RT-DETR and foreground detection proposed regions. SAM 2.1, IS-Net and MODNet supplied mask candidates. ViTMatte refined boundaries. Background repair used simple fills and LaMa, with a wider retry for risky regions. A local RTX 4070 Laptop GPU ran DirectML inference with some CPU work. LaMa ran on the CPU. WPS rendered copies of the slide in place, with the largest image moved, and with all extracted images removed.

[Back to the project](README.en.md) · [Earlier box-guided benchmark](BENCHMARK.md)
