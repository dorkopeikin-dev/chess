// Tests for the computer opponent. Run with: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const { Chess } = require("chess.js"); // same version the page loads from the CDN
const {
    materialBalance,
    chooseEasyMove,
    chooseMediumMove
} = require("../ai.js");

// Positions (FEN) used by several tests
const BACK_RANK_MATE_IN_ONE = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";     // Ra8#
const QUEEN_OR_PAWN = "4k3/8/8/3q4/p7/8/8/3QK3 w - - 0 1";             // Qxd5 (queen) or Qxa4 (pawn)
const PROMOTION = "8/P7/8/8/8/8/8/k6K w - - 0 1";                      // a8=Q is best
const DEFENDED_PAWN_BAIT = "3qk3/8/8/8/3P4/4P3/8/4K3 b - - 0 1";      // Qxd4?? exd4 loses the queen
const BACK_RANK_BAIT = "1r4k1/5ppp/8/8/8/8/1P3PPP/4R1K1 b - - 0 1";   // Rxb2?? allows Re8#
const STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

const fixedRng = value => () => value;

function assertLegal(fen, move) {
    assert.ok(move, "expected a move");
    const legal = new Chess(fen).moves({ verbose: true })
        .some(m => m.from === move.from && m.to === move.to);
    assert.ok(legal, `${move.from}-${move.to} is not legal in ${fen}`);
}

test("materialBalance counts pieces for each side", () => {
    const start = new Chess();
    assert.equal(materialBalance(start, "w"), 0);

    const queenVsQueenPawn = new Chess(QUEEN_OR_PAWN);
    assert.equal(materialBalance(queenVsQueenPawn, "w"), -1); // Q vs Q+P
    assert.equal(materialBalance(queenVsQueenPawn, "b"), 1);
});

for (const [name, choose] of [["easy", chooseEasyMove], ["medium", chooseMediumMove]]) {
    test(`${name}: plays a legal move from the start position`, () => {
        for (const r of [0, 0.25, 0.5, 0.99]) {
            assertLegal(new Chess().fen(), choose(new Chess(), fixedRng(r)));
        }
    });

    test(`${name}: returns null when there is no legal move`, () => {
        assert.equal(choose(new Chess(STALEMATE)), null);
    });

    test(`${name}: delivers mate in one`, () => {
        assert.equal(choose(new Chess(BACK_RANK_MATE_IN_ONE)).san, "Ra8#");
    });

    test(`${name}: captures the queen rather than a pawn`, () => {
        const move = choose(new Chess(QUEEN_OR_PAWN));
        assert.equal(move.to, "d5");
        assert.equal(move.captured, "q");
    });

    test(`${name}: promotes to a queen`, () => {
        const move = choose(new Chess(PROMOTION));
        assert.equal(move.to, "a8");
        assert.equal(move.promotion, "q");
    });

    test(`${name}: leaves the game unchanged after thinking`, () => {
        const chess = new Chess();
        ["e4", "e5", "Nf3"].forEach(m => chess.move(m));
        const before = chess.fen();
        const historyBefore = chess.history().length;
        choose(chess);
        assert.equal(chess.fen(), before);
        assert.equal(chess.history().length, historyBefore);
    });
}

test("easy grabs a defended pawn with its queen (it does not look ahead)", () => {
    const move = chooseEasyMove(new Chess(DEFENDED_PAWN_BAIT));
    assert.equal(move.san, "Qxd4");
});

test("medium does not hang its queen for a defended pawn", () => {
    for (const r of [0, 0.5, 0.99]) {
        const move = chooseMediumMove(new Chess(DEFENDED_PAWN_BAIT), fixedRng(r));
        assert.notEqual(move.san, "Qxd4");
    }
});

test("easy takes a pawn even when it allows mate in one", () => {
    assert.equal(chooseEasyMove(new Chess(BACK_RANK_BAIT)).san, "Rxb2");
});

test("medium never plays a move that allows mate in one", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
        const chess = new Chess(BACK_RANK_BAIT);
        const move = chooseMediumMove(chess, fixedRng(r));
        chess.move(move);
        const mateReply = chess.moves().some(san => san.endsWith("#"));
        assert.equal(mateReply, false, `${move.san} allows mate`);
    }
});

test("medium answers within a second in a busy middlegame", () => {
    const chess = new Chess("r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8");
    const start = Date.now();
    chooseMediumMove(chess);
    assert.ok(Date.now() - start < 1000, `took ${Date.now() - start}ms`);
});

test("easy and medium can play a whole game against each other with only legal moves", () => {
    const chess = new Chess();
    for (let ply = 0; ply < 300 && !chess.game_over(); ply++) {
        const choose = chess.turn() === "w" ? chooseEasyMove : chooseMediumMove;
        const move = choose(chess);
        const played = chess.move({ from: move.from, to: move.to, promotion: move.promotion });
        assert.ok(played, `illegal move ${move.from}-${move.to} at ply ${ply}`);
    }
});
