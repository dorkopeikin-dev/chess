/*
 * Computer opponent for the chess page.
 * Works in the browser (as window.ChessAI) and in Node (require("./ai.js")) for tests.
 * Every function takes a chess.js (0.10.x) game and returns a verbose move object
 * ({from, to, promotion, san, ...}) or null when there is no legal move.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.ChessAI = api;
    }
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const MATE_SCORE = 1000;

    // Legal moves, keeping only queen promotions (the computer always promotes to a queen).
    function candidateMoves(chess) {
        return chess.moves({ verbose: true })
            .filter(m => !m.promotion || m.promotion === "q");
    }

    // Material won by a move: the captured piece plus any promotion gain.
    function moveGain(move) {
        let gain = move.captured ? PIECE_VALUES[move.captured] : 0;
        if (move.promotion) gain += PIECE_VALUES[move.promotion] - PIECE_VALUES.p;
        return gain;
    }

    // Material of `color` minus material of the opponent.
    function materialBalance(chess, color) {
        let balance = 0;
        for (const row of chess.board()) {
            for (const piece of row) {
                if (!piece) continue;
                const value = PIECE_VALUES[piece.type];
                balance += piece.color === color ? value : -value;
            }
        }
        return balance;
    }

    function isMate(move) {
        return move.san.endsWith("#");
    }

    function pickRandom(list, rng) {
        return list[Math.floor(rng() * list.length)];
    }

    // Highest-scoring moves, ties broken at random so the computer doesn't repeat itself.
    function pickBest(moves, scoreOf, rng) {
        const scored = moves.map(move => ({ move, score: scoreOf(move) }));
        const best = Math.max(...scored.map(s => s.score));
        return pickRandom(scored.filter(s => s.score === best), rng).move;
    }

    /*
     * EASY: checkmate if possible, otherwise grab the most valuable piece,
     * otherwise play any move. It never looks at what the opponent can do back.
     */
    function chooseEasyMove(chess, rng = Math.random) {
        const moves = candidateMoves(chess);
        if (!moves.length) return null;

        const mates = moves.filter(isMate);
        if (mates.length) return pickRandom(mates, rng);

        const captures = moves.filter(m => moveGain(m) > 0);
        if (captures.length) return pickBest(captures, moveGain, rng);

        return pickRandom(moves, rng);
    }

    /*
     * MEDIUM: looks one move ahead for each side (2-ply minimax on material).
     * For every move it assumes the opponent answers with their best capture,
     * so it stops hanging pieces and avoids moves that allow mate in one.
     */
    function scoreMediumMove(chess, move, balance) {
        if (isMate(move)) return MATE_SCORE;

        chess.move({ from: move.from, to: move.to, promotion: move.promotion });
        try {
            if (chess.in_draw()) return 0; // stalemate, repetition, 50-move rule, too little material

            let worstLoss = 0;
            for (const reply of chess.moves({ verbose: true })) {
                if (isMate(reply)) return -MATE_SCORE;
                worstLoss = Math.max(worstLoss, moveGain(reply));
            }
            return balance + moveGain(move) - worstLoss;
        } finally {
            chess.undo();
        }
    }

    function chooseMediumMove(chess, rng = Math.random) {
        const moves = candidateMoves(chess);
        if (!moves.length) return null;

        const balance = materialBalance(chess, chess.turn());
        return pickBest(moves, m => scoreMediumMove(chess, m, balance), rng);
    }

    return {
        PIECE_VALUES,
        materialBalance,
        chooseEasyMove,
        chooseMediumMove
    };
});
