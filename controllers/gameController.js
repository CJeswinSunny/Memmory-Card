const emojis = ['🍎', '🍌', '🍒', '🍇', '🍉', '🍋', '🥭', '🍓'];

exports.getLanding = (req, res) => {
    res.render('index', { title: 'Memory Duel' });
};

exports.startGame = (req, res) => {
    const difficulty = req.body.difficulty || 'easy';
    const deck = shuffleDeck([...emojis, ...emojis]); // 8 pairs

    req.session.game = {
        deck: deck, // The actual card values
        revealed: [], // Indices of currently flipped cards (limited to 2)
        matched: [], // Indices of matched cards
        turn: 'player', // 'player' or 'ai'
        scores: { player: 0, ai: 0 },
        difficulty: difficulty,
        memory: [] // AI memory: [{index, value}]
    };

    res.redirect('/game');
};

exports.getGame = (req, res) => {
    if (!req.session.game) return res.redirect('/');

    // For rendering, we only show values of revealed or matched cards
    const game = req.session.game;
    const viewDeck = game.deck.map((card, index) => {
        if (game.matched.includes(index) || game.revealed.includes(index)) {
            return { value: card, status: 'revealed' };
        }
        return { value: null, status: 'hidden' };
    });

    res.render('game', {
        deck: viewDeck,
        scores: game.scores,
        turn: game.turn,
        difficulty: game.difficulty
    });
};

exports.flipCard = (req, res) => {
    const game = req.session.game;
    const index = parseInt(req.body.index);

    if (!game || game.turn !== 'player' || game.revealed.includes(index) || game.matched.includes(index)) {
        return res.json({ success: false, message: 'Invalid move' });
    }

    // Reveal card
    game.revealed.push(index);
    const cardValue = game.deck[index];

    // Update AI memory
    updateMemory(game, index, cardValue);

    const response = {
        success: true,
        index: index,
        cardValue: cardValue,
        revealedCount: game.revealed.length
    };

    // Check for match/turn end
    if (game.revealed.length === 2) {
        const [firstIndex, secondIndex] = game.revealed;
        const match = game.deck[firstIndex] === game.deck[secondIndex];

        if (match) {
            game.matched.push(firstIndex, secondIndex);
            game.scores.player += 10;
            game.revealed = [];
            response.match = true;
            response.scores = game.scores;

            if (game.matched.length === game.deck.length) {
                response.gameOver = true;
                response.winner = getWinner(game.scores);
            }
        } else {
            response.match = false;
            // Turn switches to AI after delay (handled by client)
            game.turn = 'ai';
            game.revealed = []; // Will complete turn in separate step or client logic?
            // Actually, we must clear revealed on server for next request, 
            // but client needs to see them first.
            // Client will receive "match: false". Then client waits, flips back.
            // Server simply resets revealed immediately? No, if client calls again before animation finishes?
            // "State" is correct: no current revealed cards for *next* turn.
        }

        response.turn = game.turn;
    }

    req.session.save(() => {
        res.json(response);
    });
};

exports.aiTurn = (req, res) => {
    const game = req.session.game;
    if (!game || game.turn !== 'ai' || game.matched.length === game.deck.length) {
        return res.json({ success: false });
    }

    // AI Logic
    // Step 1: Pick a card
    // Step 2: Pick second card
    // Since this is one request, we simulate the *result* of the AI turn?
    // Or we return one move at a time?
    // "AI takes alternate turns... Show AI is thinking..."
    // Better to have client request "ai-move" -> returns 1st card.
    // Client waits.
    // Client requests "ai-move" -> returns 2nd card.

    // Let's implement single card flip per request for AI too.

    let moveIndex = getAiMove(game);

    game.revealed.push(moveIndex);
    const cardValue = game.deck[moveIndex];
    updateMemory(game, moveIndex, cardValue);

    const response = {
        success: true,
        index: moveIndex,
        cardValue: cardValue,
        revealedCount: game.revealed.length
    };

    if (game.revealed.length === 2) {
        const [firstIndex, secondIndex] = game.revealed;
        const match = game.deck[firstIndex] === game.deck[secondIndex];

        if (match) {
            game.matched.push(firstIndex, secondIndex);
            game.scores.ai += 10;
            game.revealed = [];
            response.match = true;
            response.scores = game.scores;

            // AI gets another turn? Rules say: "If a match is found -> player gets another turn"
            // Usually AI also gets another turn. "If match found -> player gets another turn".
            // Implies turn retention.
            // Turn remains 'ai'.

            if (game.matched.length === game.deck.length) {
                response.gameOver = true;
                response.winner = getWinner(game.scores);
            }
        } else {
            game.turn = 'player';
            game.revealed = [];
            response.match = false;
            response.turn = 'player';
        }
    }

    req.session.save(() => {
        // Artifical delay is on client side
        res.json(response);
    });
};

exports.getResult = (req, res) => {
    if (!req.session.game) return res.redirect('/');
    res.render('result', {
        scores: req.session.game.scores,
        winner: getWinner(req.session.game.scores)
    });
};

// --- Helpers ---

function shuffleDeck(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function updateMemory(game, index, value) {
    // Basic memory management
    // If Hard: remembers everything
    // If Medium: remembers last 6
    // If Easy: remembers last 2

    const existingEntry = game.memory.find(m => m.index === index);
    if (!existingEntry) {
        game.memory.push({ index, value });
    }

    // Trim memory based on difficulty
    let limit = 100; // Hard/Default
    if (game.difficulty === 'medium') limit = 6;
    if (game.difficulty === 'easy') limit = 2;

    if (game.memory.length > limit) {
        // Remove oldest? Or random? Usually oldest.
        // But we just pushed to end, so shift from start.
        game.memory.shift();
    }
}

function getAiMove(game) {
    const available = game.deck.map((_, i) => i)
        .filter(i => !game.matched.includes(i) && !game.revealed.includes(i));

    // 1. Try to find a match in memory
    // If we have a revealed card (1st flip done), check if its pair is in memory
    if (game.revealed.length === 1) {
        const currentCard = game.deck[game.revealed[0]];
        const matchInMemory = game.memory.find(m => m.value === currentCard && m.index !== game.revealed[0]);

        // If match in memory AND it's still available (not matched/revealed)
        if (matchInMemory && !game.matched.includes(matchInMemory.index)) {
            // Difficulty check: Easy AI might miss this? 
            // "Easy: Mostly random". "Medium: Partial matching". "Hard: Perfect".
            // We can use probability.
            const chance = game.difficulty === 'hard' ? 1 : (game.difficulty === 'medium' ? 0.8 : 0.2);
            if (Math.random() < chance) return matchInMemory.index;
        }
    }

    // 2. If 1st flip (revealed.length === 0), check if we have a pair in memory
    if (game.revealed.length === 0) {
        // Group memory by value
        const counts = {};
        game.memory.forEach(m => {
            if (!game.matched.includes(m.index)) {
                counts[m.value] = (counts[m.value] || []).concat(m.index);
            }
        });

        for (const val in counts) {
            if (counts[val].length === 2) {
                // Found a pair!
                const chance = game.difficulty === 'hard' ? 1 : (game.difficulty === 'medium' ? 0.6 : 0.1);
                if (Math.random() < chance) return counts[val][0];
            }
        }
    }

    // 3. Random fallback
    const randomIndex = Math.floor(Math.random() * available.length);
    return available[randomIndex];
}

function getWinner(scores) {
    if (scores.player > scores.ai) return 'Player';
    if (scores.ai > scores.player) return 'AI';
    return 'Draw';
}
