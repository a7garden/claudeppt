// 라이브 요소 런타임 — deck:// 이 live/*.html 을 내줄 때 <head> 맨 앞에 끼워 넣는다 (원본 파일에는 없다).
// 라이브 요소는 슬라이드 안 <iframe src="../live/<이름>.html"> 로 들어가는 웹 문서다. 캔버스 · WebGL · CSS 애니메이션 · 스크립트가 그대로 돈다.
// 이 문서는 슬라이드 창(부모 · rt.js)하고만 말한다. 앱 창은 슬라이드 창이 아닌 곳에서 온 말을 버린다 (frames.ts).
//
// 받는 말 (부모 → 여기)                       보내는 말 (여기 → 부모)
//   ask              인사를 다시 해 달라          hello              여기 떴다 (처음 한 번 · ask 마다)
//   snap {req}       지금 모습을 PNG 로          snapped {req, data | error}
//   pace {run}       false 면 멈춘다(썸네일)      key {key, shift}   쪽 넘김 키 — 장면을 누른 뒤에도 쪽이 넘어가게
//
// 그림이 되는 때: PPTX · PDF · 쪽 그림 · 인쇄. 문서가 정할 수 있는 것
//   window.deckoReady   Promise — 그림을 뜨기 전에 기다린다 (텍스처 · 자료를 다 읽을 때까지. 5초까지)
//   window.deckoPoster  async () => data: 주소 | 캔버스 — 지금 모습 대신 이 그림을 쓴다
(() => {
	if (window.__deckoLive) return;
	window.__deckoLive = true;
	const send = (m) => parent.postMessage({ __live: 1, ...m }, "*");

	// ── 그림 틀 — 문서가 쓰는 requestAnimationFrame 을 이 런타임이 몬다 ──
	// 1. 내보내기 · 쪽 그림은 화면 밖 창에서 그린다. 브라우저는 화면 밖 다른 출처 창의 틀을 멈추거나 늦춰,
	//    그대로 두면 WebGL 장면이 한 번도 그려지지 않은 채 빈 그림으로 나간다 — 틀이 100ms 안에 안 오면 타이머로 넘긴다.
	// 2. 쪽 목록 썸네일처럼 작게 그리는 창에서는 처음 모습에서 멈춘다(pace) — 쪽마다 장면이 돌면 앱이 느려진다.
	// 3. 그림을 뜰 때는 문서가 한 틀을 다 그린 바로 그 자리에서 캔버스를 읽는다 (afterFlush) — preserveDrawingBuffer 없는 WebGL 은
	//    틀이 끝나면 버퍼가 비워진다.
	const raf0 = window.requestAnimationFrame.bind(window);
	let running = true, queue = [], seq = 0, tick = 0, afterFlush = [];
	const flush = (token) => {
		if (token !== tick) return;
		tick++;
		const q = queue, ts = performance.now();
		queue = [];
		for (const [, cb] of q) try { cb(ts); } catch (err) { setTimeout(() => { throw err; }); }
		for (const f of afterFlush.splice(0)) f();
		if (queue.length) schedule();
	};
	const schedule = () => {
		if (!running) return;
		const token = tick;
		raf0(() => flush(token));
		setTimeout(() => flush(token), 100);
	};
	window.requestAnimationFrame = (cb) => {
		const id = ++seq;
		if (!queue.length && running) schedule();
		queue.push([id, cb]);
		return id;
	};
	window.cancelAnimationFrame = (id) => { queue = queue.filter((x) => x[0] !== id); };
	const pace = (run) => {
		if (run === running) return;
		running = run;
		for (const a of document.getAnimations?.() ?? []) run ? a.play() : a.pause();
		for (const v of document.querySelectorAll("video")) if (!run) v.pause();
		if (run && queue.length) schedule();
	};

	// ── 그림 — 문서가 틀을 그린 직후(그리는 문서가 없으면 바로) ──
	const frame = () => new Promise((r) => {
		if (!queue.length) return r();
		afterFlush.push(r);
	});
	const toData = (url) => fetch(url).then((r) => r.blob()).then((b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); })).catch(() => url);
	const URLS = /url\(\s*["']?([^"')]+)["']?\s*\)/g;
	const inline = async (v) => {
		let out = v;
		for (const m of [...v.matchAll(URLS)]) if (!m[1].startsWith("#") && !m[1].startsWith("data:")) out = out.replace(m[0], `url("${await toData(new URL(m[1], location.href).href)}")`);
		return out;
	};
	const canvasData = (c) => { try { return c.toDataURL("image/png"); } catch { return ""; } };
	const videoData = (v) => {
		try {
			const c = document.createElement("canvas");
			c.width = v.videoWidth || v.clientWidth;
			c.height = v.videoHeight || v.clientHeight;
			c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
			return c.toDataURL("image/png");
		} catch { return ""; }
	};
	/** 계산된 서식을 박은 복제본을 SVG foreignObject 로 그린다 (rt.js bake 와 같은 길). caps 는 그림 틀 안에서 미리 읽어 둔 캔버스 · 비디오 그림 */
	async function dom(W, H, caps) {
		const all = [document.body, ...document.body.querySelectorAll("*")];
		if (all.length > 3000) throw new Error("too many");
		const clone = document.body.cloneNode(true);
		const dst = [clone, ...clone.querySelectorAll("*")];
		for (let i = 0; i < all.length; i++) {
			const s = all[i], d = dst[i];
			if (s.tagName === "SCRIPT" || s.tagName === "NOSCRIPT") { d.remove(); continue; }
			const cs = getComputedStyle(s);
			let t = "";
			for (let k = 0; k < cs.length; k++) {
				const p = cs[k];
				if (/^(inset|inline-size|block-size|(min|max)-(inline|block)-size)|-(inline|block)(-|$)/.test(p)) continue;
				let v = cs.getPropertyValue(p);
				if (v.includes("url(")) v = await inline(v);
				t += `${p}:${v};`;
			}
			d.setAttribute("style", t);
			const pic = caps.get(s);
			if (pic !== undefined) {
				const im = document.createElement("img");
				if (pic) im.src = pic;
				im.setAttribute("style", t);
				d.replaceWith(im);
				continue;
			}
			if (s.tagName === "IMG") d.setAttribute("src", await toData(s.currentSrc || s.src));
			if (s.tagName === "image" || s.tagName === "use") {
				const h = s.getAttribute("href") || s.getAttribute("xlink:href");
				if (h && !h.startsWith("#")) d.setAttribute("href", await toData(new URL(h, location.href).href));
			}
		}
		const hs = getComputedStyle(document.documentElement);
		const wrap = document.createElement("div");
		wrap.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
		wrap.setAttribute("style", `position:relative;width:${W}px;height:${H}px;overflow:hidden;margin:0;background:${hs.backgroundColor}`);
		const fonts = [];
		for (const sh of document.styleSheets) {
			let rules;
			try { rules = sh.cssRules; } catch { continue; }
			for (const r of rules) if (r instanceof CSSFontFaceRule) fonts.push(await inline(r.cssText));
		}
		const st = document.createElement("style");
		st.textContent = fonts.join("\n");
		wrap.append(st, clone);
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(wrap)}</foreignObject></svg>`;
		const img = new Image();
		img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
		await img.decode();
		if (!img.naturalWidth) throw new Error("decode failed");
		return img;
	}
	async function snap(scale) {
		const W = Math.max(1, innerWidth), H = Math.max(1, innerHeight);
		if (typeof window.deckoPoster === "function") {
			const p = await window.deckoPoster();
			if (typeof p === "string" && p.startsWith("data:image/")) return p;
			if (p instanceof HTMLCanvasElement) return p.toDataURL("image/png");
		}
		if (window.deckoReady && typeof window.deckoReady.then === "function") await Promise.race([window.deckoReady, new Promise((r) => setTimeout(r, 5000))]).catch(() => {});
		await document.fonts?.ready;
		const c = document.createElement("canvas");
		c.width = Math.round(W * scale);
		c.height = Math.round(H * scale);
		const g = c.getContext("2d");
		g.scale(scale, scale);
		// 문서가 이 틀을 그린 직후 — WebGL 버퍼가 비워지기 전에 캔버스 · 비디오를 모두 읽고, 복제본이 실패할 때 쓸 판도 같이 그린다.
		// 이 사이에 await 를 두지 않는다 (틀이 끝나면 preserveDrawingBuffer 없는 WebGL 캔버스는 빈 그림을 준다)
		await frame();
		const caps = new Map();
		g.fillStyle = getComputedStyle(document.body).backgroundColor || getComputedStyle(document.documentElement).backgroundColor || "transparent";
		g.fillRect(0, 0, W, H);
		for (const el of document.querySelectorAll("canvas, video")) {
			caps.set(el, el.tagName === "CANVAS" ? canvasData(el) : videoData(el));
			const r = el.getBoundingClientRect();
			if (r.width >= 1 && r.height >= 1) try { g.drawImage(el, r.left, r.top, r.width, r.height); } catch {}
		}
		try {
			const img = await dom(W, H, caps);
			g.setTransform(1, 0, 0, 1, 0, 0);
			g.clearRect(0, 0, c.width, c.height);
			g.drawImage(img, 0, 0, c.width, c.height);
		} catch {}
		return c.toDataURL("image/png");
	}

	addEventListener("message", async (e) => {
		if (e.source !== parent) return;
		const m = e.data;
		if (!m || !m.__live) return;
		if (m.t === "ask") send({ t: "hello" });
		else if (m.t === "pace") pace(!!m.run);
		else if (m.t === "snap") {
			const was = running;
			pace(true);
			try { send({ t: "snapped", req: m.req, data: await snap(Math.min(3, Math.max(0.25, +m.scale || 2))) }); }
			catch (err) { send({ t: "snapped", req: m.req, error: String(err) }); }
			finally { pace(was); }
		}
	});
	// 문서가 쓰지 않은 쪽 넘김 키만 슬라이드 창으로 — 문서가 방향키를 쓰면(preventDefault) 넘기지 않는다
	const PAGE = new Set(["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " ", "Enter", "Backspace", "Escape", "F5"]);
	addEventListener("keydown", (e) => {
		if (e.defaultPrevented || !PAGE.has(e.key) || e.ctrlKey || e.altKey || e.metaKey) return;
		const t = e.target;
		if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
		send({ t: "key", key: e.key, shift: e.shiftKey });
		e.preventDefault();
	});
	// 슬라이드 창에 왔다고 알린다 — 그래야 굽기가 이 창의 그림을 기다린다. 슬라이드 런타임이 늦게 뜨면 ask 로 다시 묻는다
	send({ t: "hello" });
})();
