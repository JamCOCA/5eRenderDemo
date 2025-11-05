"use strict";

/**
 * Renderer Demo 页面脚本
 * - 左侧使用 Ace Editor 输入/编辑 JSON
 * - 右侧根据选择的渲染器（HTML/Markdown/Cards）实时预览
 * - 使用本页存储记忆上次的渲染器选择与编辑内容
 */

/** 默认示例数据文件位置（用于初始化编辑器内容） */
const JSON_URL = "data/renderdemo.json";
/** 本页存储的键名：用于保存/恢复编辑器内容 */
const STORAGE_LOCATION = "demoInput";

// 页面加载完成后，读取上次选择的渲染器类型与默认 JSON，初始化 Demo
window.addEventListener("load", async () => {
	const rendererType = await StorageUtil.pGetForPage("renderer");
	const data = await DataUtil.loadJSON(JSON_URL);
	return initDemo(data, rendererType);
});

/**
 * 初始化渲染演示页面
 * @param {Object} data - 从 JSON_URL 加载的示例数据
 * @param {"html"|"md"|"cards"} rendererType - 上次选择的渲染器（可能为 undefined）
 */
async function initDemo (data, rendererType) {
	// 取第一条示例作为默认 JSON，并删除内部属性
	const defaultJson = data.data[0];
	delete defaultJson.__prop;

	let renderer;

	const msg = es(`#message`);
	const out = es(`#pagecontent`);

	const selRenderer = es(`#demoSelectRenderer`);
	const btnRender = es(`#demoRender`);
	const btnReset = es(`#demoReset`);

	/**
	 * 根据选择切换渲染器，并调整输出容器的样式
	 * - html: 使用 Renderer
	 * - md: 使用 RendererMarkdown，并以等宽/保留空白显示
	 * - cards: 使用 RendererCard，并以等宽/保留空白显示
	 */
	function setRenderer (rendererType) {
		switch (rendererType) {
			case "html": {
				renderer = Renderer.get();
				out.removeClass("whitespace-pre").removeClass("code");
				break;
			}
			case "md": {
				renderer = RendererMarkdown.get();
				out.addClass("whitespace-pre").addClass("code");
				break;
			}
			case "cards": {
				renderer = RendererCard.get();
				out.addClass("whitespace-pre").addClass("code");
				break;
			}
			default: throw new Error(`Unhandled renderer!`);
		}
	}

	setRenderer(rendererType || "html");
	selRenderer.val(rendererType || "html");

	// 初始化 Ace 编辑器，设置为 JSON 模式
	const editor = await EditorUtil.pInitEditor("jsoninput", {mode: "ace/mode/json"});

	/**
	 * 执行一次渲染：从编辑器读取 JSON → 调用渲染器 → 写入到 #pagecontent
	 * - 若 JSON 解析失败，在顶部显示提示，并在控制台异步抛出错误便于定位
	 */
	function demoRender () {
		msg.html("");
		const renderStack = [];
		let json;
		try {
			json = JSON.parse(editor.getValue());
		} catch (e) {
			msg.html(`Invalid JSON! We recommend using <a href="https://jsonlint.com/" target="_blank" rel="noopener noreferrer">JSONLint</a>.`);
			setTimeout(() => {
				throw e;
			});
		}

		renderer.setFirstSection(true);
		renderer.resetHeaderIndex();
		renderer.recursiveRender(json, renderStack);
		out.html(`
			<tr><th class="ve-tbl-border" colspan="6"></th></tr>
			<tr><td colspan="6">${renderStack.join("")}</td></tr>
			<tr><th class="ve-tbl-border" colspan="6"></th></tr>
		`);
	}

	/**
	 * 重置编辑器为默认 JSON，并立即渲染
	 */
	function demoReset () {
		editor.setValue(JSON.stringify(defaultJson, null, "\t"));
		editor.clearSelection();
		demoRender();
		editor.selection.moveCursorToPosition({row: 0, column: 0});
	}

	try {
		// 尝试恢复上次编辑内容；若存在则直接渲染，否则加载默认示例
		const prevInput = await StorageUtil.pGetForPage(STORAGE_LOCATION);
		if (prevInput) {
			editor.setValue(prevInput, -1);
			demoRender();
		} else demoReset();
	} catch (ignored) {
		// 恢复失败（如本地存储不可用）则回退到默认示例
		setTimeout(() => { throw ignored; });
		demoReset();
	}

	// 编辑器内容变化时，防抖 150ms 自动渲染并保存当前内容
	const renderAndSaveDebounced = MiscUtil.debounce(() => {
		demoRender();
		StorageUtil.pSetForPage(STORAGE_LOCATION, editor.getValue());
	}, 150);

	// 渲染器选择变更：切换渲染器、立即渲染、并记住选择
	selRenderer.onn("change", () => {
		const val = selRenderer.val();
		setRenderer(val);
		demoRender();
		StorageUtil.pSetForPage("renderer", val);
	});
	// 点击“重置”：恢复默认 JSON
	btnReset.onn("click", () => demoReset());
	// 点击“Render”：手动触发渲染
	btnRender.onn("click", () => demoRender());
	// Ace 的特别事件格式：监听内容变化
	editor.on("change", () => renderAndSaveDebounced()); // N.B. specific "change" format required by Ace.js

	// 广播工具加载完成事件（供页面/其他脚本监听）
	window.dispatchEvent(new Event("toolsLoaded"));
}
