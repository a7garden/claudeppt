// 슬라이드 번호: 추가 기능 예제 (docs/extensions.md)
// 넣은 번호에는 이름표 클래스 x-slide-numbers 를 붙여, 다시 누를 때 지난번 것을 찾아 지운다.

const TAG = "x-slide-numbers";

decko.command("add", async () => {
	const last = (await decko.storage.get("options")) || { skipFirst: true, prefix: "" };
	const v = await decko.ui.form({
		title: "슬라이드 번호",
		fields: [
			{ id: "prefix", label: "번호 앞에 붙일 글", value: last.prefix, placeholder: "예: p." },
			{ id: "skipFirst", label: "표지(첫 슬라이드)에는 넣지 않기", type: "checkbox", value: last.skipFirst },
		],
		ok: "넣기",
	});
	if (!v) return;
	await decko.storage.set("options", v);
	const deck = await decko.deck.info();
	let n = 0;
	for (const s of deck.slides) {
		decko.ui.progress(`${s.no}/${deck.slides.length}`);
		const changes = [{ selector: "." + TAG, all: true, remove: true }];
		if (!(v.skipFirst && s.no === 1)) {
			changes.push({
				selector: ".slide",
				append: `<div class="${TAG}" style="position:absolute; right:40px; bottom:24px; font-size:14px; color:var(--muted)">${escape(v.prefix)}${s.no}</div>`,
			});
			n++;
		}
		await decko.slides.update(s.id, changes);
	}
	await decko.ui.notify(`슬라이드 ${n}장에 번호를 넣었습니다`);
});

decko.command("remove", async () => {
	const deck = await decko.deck.info();
	let n = 0;
	for (const s of deck.slides) n += await decko.slides.update(s.id, [{ selector: "." + TAG, all: true, remove: true }]);
	await decko.ui.notify(n ? `번호 ${n}개를 지웠습니다` : "지울 번호가 없습니다");
});

function escape(s) {
	return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
