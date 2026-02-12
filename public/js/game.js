const cards = document.querySelectorAll('.card');
const playerScoreEl = document.getElementById('player-score');
const aiScoreEl = document.getElementById('ai-score');
const turnTextEl = document.getElementById('turn-text');
const aiThinkingEl = document.getElementById('ai-thinking');
const resultModal = document.getElementById('result-modal');
const finalScoreEl = document.getElementById('final-score');
const winnerTextEl = document.getElementById('winner-text');

let isProcessing = false;

// Attach listeners
cards.forEach(card => {
    card.addEventListener('click', () => handlePlayerClick(card));
});

// Check initial turn (e.g. after reload)
if (turnTextEl.innerText.includes('AI')) {
    playAiTurn();
}

async function handlePlayerClick(card) {
    // Prevent clicks if processing, already flipped/matched, or not player turn
    if (isProcessing || card.classList.contains('flipped') || card.classList.contains('matched')) return;

    // Double check turn text just in case
    if (turnTextEl.innerText.includes('AI')) return;

    const index = card.getAttribute('data-index');
    isProcessing = true; // Lock interactions

    try {
        const response = await fetch('/flip-card', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ index })
        });
        const data = await response.json();

        if (data.success) {
            updateCard(index, data.cardValue);

            if (data.match) {
                handleMatch(data);
                // Matched! Player goes again.
                // Unlock immediately for next move.
                isProcessing = false;
            } else {
                if (data.revealedCount === 2) {
                    // 2nd card, no match.
                    await handleNoMatch(data);
                    // handleNoMatch will unlock if it becomes player turn again 
                    // or trigger AI if it becomes AI turn.
                } else {
                    // 1st card revealed. Still player turn. Unlock.
                    isProcessing = false;
                }
            }
        } else {
            console.error(data.message);
            isProcessing = false;
        }
    } catch (err) {
        console.error("Error:", err);
        isProcessing = false;
    }
}

async function playAiTurn() {
    isProcessing = true;
    updateTurnIndicator('ai');
    aiThinkingEl.classList.remove('hidden');

    await wait(1000); // Thinking time

    try {
        const response = await fetch('/ai-turn', { method: 'POST' });
        const data = await response.json();

        if (data.success) {
            updateCard(data.index, data.cardValue);

            if (data.match) {
                handleMatch(data);
                if (!data.gameOver) {
                    await wait(800);
                    playAiTurn(); // AI matched, goes again
                }
            } else {
                if (data.revealedCount === 1) {
                    // AI flipped 1st card. Wait and flip 2nd.
                    await wait(800);
                    playAiTurn();
                } else {
                    // AI flipped 2nd card. No match.
                    await handleNoMatch(data);
                }
            }
        } else {
            // If AI failed (e.g. game over or wrong turn), stop
            isProcessing = false;
        }
    } catch (err) {
        console.error("AI Error:", err);
        isProcessing = false;
    }
}

function updateCard(index, value) {
    const card = document.querySelector(`.card[data-index="${index}"]`);
    if (card) {
        const back = card.querySelector('.card-back');
        back.innerText = value;
        card.classList.add('flipped');
    }
}

function handleMatch(data) {
    // Update scores
    playerScoreEl.innerText = data.scores.player;
    aiScoreEl.innerText = data.scores.ai;

    // Mark cards as matched visually
    // We select all flipped cards that are not yet matched
    document.querySelectorAll('.card.flipped:not(.matched)').forEach(c => {
        c.classList.add('matched');
    });

    if (data.gameOver) {
        showGameOver(data);
    }
}

async function handleNoMatch(data) {
    // Keep locked while showing cards
    await wait(1200);

    // Flip back unmatched cards
    document.querySelectorAll('.card.flipped:not(.matched)').forEach(c => {
        c.classList.remove('flipped');
        setTimeout(() => {
            // Clear text after flip animation starts to prevent cheating? 
            // Or just clear it. Transition is 0.6s.
            // If we clear immediately, user sees blank back immediately?
            // No, backface hidden.
            // But if we clear text, and we are rotating Y 180 -> 0...
            // .card-back is at 180.
            // We remove .flipped -> rotates to 0 (front visible).
            // Back is hidden. So clearing text is fine.
            const back = c.querySelector('.card-back');
            if (back) back.innerText = '';
        }, 300);
    });

    if (data.turn === 'ai') {
        playAiTurn();
    } else {
        updateTurnIndicator('player');
        // Player turn now. Unlock.
        // isProcessing is cleared in updateTurnIndicator
    }
}

function updateTurnIndicator(turn) {
    if (turn === 'ai') {
        turnTextEl.innerText = 'AI Turn';
        turnTextEl.style.color = '#ff6b6b';
        aiThinkingEl.classList.remove('hidden');
    } else {
        turnTextEl.innerText = 'Your Turn';
        turnTextEl.style.color = '#4ade80';
        aiThinkingEl.classList.add('hidden');
        isProcessing = false;
    }
}

function showGameOver(data) {
    resultModal.classList.remove('hidden');
    winnerTextEl.innerText = data.winner + " Wins!";
    finalScoreEl.innerText = `${data.scores.player} - ${data.scores.ai}`;
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
