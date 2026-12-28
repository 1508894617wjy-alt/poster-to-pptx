# 砾光 L7 · 图片拆解记录

PPT Rebuild · by 冰冰瓜瓜猫　｜　[English](AUTO-LAYERS.en.md)

为公开演示从零创作的虚构项目。月面车与三件部件为 AI 概念插图，地形、行驶路径、工程设定和数据均为模拟内容。没有使用客户订单页。6 个分区合计 2,400 米，计划 180 点，完成 174 点，完成率 96.7%。同一模拟任务的基准和优化能耗为 500 Wh、382 Wh，差值 118 Wh，节能率 23.6%。

## 三份 PPTX 的区别

1. [设计原稿](https://1508894617wjy-alt.github.io/ppt-rebuild/editable.pptx)用 WPS 演示 12 导出 [1920 × 1080 PNG](source.png)。原稿自带三张有数据源的原生图表。图片识别阶段只接收 PNG。
2. [自动初稿](https://1508894617wjy-alt.github.io/ppt-rebuild/L7-raw.pptx)在 Node 中使用本项目 PP-OCRv4 模型、识别和分层逻辑、PPTX 导出器，配合本地 Canvas 和 ONNX Runtime Web 运行。记录 118 个候选框、55 个文字对象、一个图片片段和一张 5 × 7 原生表格。候选内有误识别和装饰线，浏览器字体和像素处理差异会影响结果。
3. [精修拆解稿](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.pptx)从同一批识别结果继续处理。剔除误检，补充 9 个区域，校对标题、数字、标点，修正表格字形和对齐。最终有 **38 个文本框、9 个独立图片区、1 张原生表格和 1 张底图**。图中引线跟随整车一起移动，图表为图片，部分装饰、小字和单位保留在底图中，移走后可见填色差异。

[浏览分层](https://1508894617wjy-alt.github.io/ppt-rebuild/auto-layers.html)　·　[识别框与指导区域](detect.png)　·　[互换相机与取芯钻](auto-move.png)　·　[移除九个图片区域](auto-removed.png)　·　[残留底图](auto-background.png)

## 动手查验

执行 `python verify.py`，核对生成的 `edit-test.pptx`。下面是 WPS 演示实际导出的三个局部。网页预览使用预先渲染的图，默认在线示例会对 PNG 重新识别。

![标题、相机与单元格](proof.png)
