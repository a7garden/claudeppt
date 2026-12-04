import { expect, test } from "vitest";
import { hasUrl } from "./urlAsk";

test("요청 글의 웹 주소를 알아본다", () => {
	expect(hasUrl("이 기사로 덱 만들어 줘 https://example.com/a?b=1")).toBe(true);
	expect(hasUrl("www.example.co.kr 참고")).toBe(true);
	expect(hasUrl("http://localhost:3000")).toBe(true);
	expect(hasUrl("매출 3.5% 증가, 파일 report.pdf")).toBe(false);
	expect(hasUrl("@3 제목 바꿔 줘")).toBe(false);
});
