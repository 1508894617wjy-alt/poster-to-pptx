# L7 · Rebuilding a competition slide

PPT Rebuild · by 冰冰瓜瓜猫　|　[中文](AUTO-LAYERS.md)

A fictional lunar rover, AI-generated engineering artwork and simulated mission data. The six sectors total 2,400 m. The rover completes 174 of 180 samples. Energy use falls from 500 to 382 Wh in this illustration.

1. [Authoring file](https://1508894617wjy-alt.github.io/ppt-rebuild/editable.pptx) contains the original three native charts. WPS Presentation 12 rendered it to [a single PNG](source.png).
2. [Automatic pass](https://1508894617wjy-alt.github.io/ppt-rebuild/L7-raw.pptx) received the PNG alone. This run used the project’s PP-OCRv4 models, recognition, layout and export routines in Node with a local canvas and ONNX Runtime Web. It identified 118 candidate regions, produced 55 text boxes, one partial picture and a 5 × 7 native table. Some decorations were mistaken for text. Browser results can vary.
3. [Reviewed result](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.pptx) uses the same detections with guided regions, corrected text and adjusted typography. It contains 38 text boxes, nine picture regions, a native table and a background. Callouts stay with the rover. Charts move as pictures. Some labels stay on the base and fills can differ.

[Toggle pictures](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html#en) · [Swap camera and drill](auto-move.png) · [Remove pictures](auto-removed.png) · [Remaining background](auto-background.png)

Run `python verify.py` to create a modified copy. The WPS detail comparison shows a heading change, a removed camera and a time change from 56 to 59 minutes.

![WPS comparison](proof.png)
