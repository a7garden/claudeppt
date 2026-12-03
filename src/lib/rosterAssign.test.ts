import { describe, expect, it } from "vitest";
import { mergeAssign, splitAssign } from "./rosterAssign";

const people = [{ id: "p2", name: "민수", slides: ["s2"] }];

describe("담당의 원본 : 명부 사람은 명부, 나머지는 파일", () => {
	it("명부 사람의 이름은 파일 몫에서 지우고 명부 몫을 더한다", () => {
		const file = { s1: ["민수", "지영"], s3: ["민수"] };
		expect(mergeAssign(file, people)).toEqual({ s1: ["지영"], s2: ["민수"] });
	});

	it("명부가 없으면 파일 그대로", () => {
		expect(mergeAssign({ s1: ["지영"] }, [])).toEqual({ s1: ["지영"] });
	});

	it("명부 사람을 더하고 빼면 명부를 바꾸고, 파일에는 명부 밖 사람만 쓴다", () => {
		const add = splitAssign("s1", ["지영", "민수"], { s1: ["지영"] }, people);
		expect(add.file).toEqual({ s1: ["지영"] });
		expect(add.changes).toEqual([{ id: "p2", slides: ["s2", "s1"] }]);

		const drop = splitAssign("s2", [], {}, people);
		expect(drop.file).toEqual({});
		expect(drop.changes).toEqual([{ id: "p2", slides: [] }]);
	});

	it("명부 사람의 담당이 그대로면 명부를 고치지 않는다", () => {
		expect(splitAssign("s2", ["민수", "지영"], {}, people)).toEqual({ file: { s2: ["지영"] }, changes: [] });
	});
});
